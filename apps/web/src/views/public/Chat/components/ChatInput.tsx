import { ArrowUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { KeyboardEvent } from "react";
import {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AddIcon,
  CheckIcon,
  ClipIcon,
  DropIcon,
  ScreenshotIcon,
  SearchIcon,
  StashIcon,
  StopIcon,
} from "../../../../assets/icons";
import { candyBarState } from "../../../../components/ui/candyBar/candyBarState";
import FileChargeConfirmModal, {
  type FileChargeConfirmRequest,
} from "../../../../components/ui/FileChargeConfirmModal";
import { MshDropdown, type MshDropdownItem } from "../../../../components/ui/MshDropdown";
import { MshModal } from "../../../../components/ui/MshModal";
import MshScrollRow from "../../../../components/ui/MshScrollRow";
import MshTooltip from "../../../../components/ui/MshTooltip";
import { useAgentOutlet } from "../../../../contexts/AgentOutletContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { getStorageRevision } from "../../../../lib/accountStorage";
import {
  getDraft,
  getImageDraft,
  getPastedDraft,
  saveDraft,
  saveImageDraft,
  savePastedDraft,
} from "../../../../lib/agentLocal";
import {
  CHAT_MIXED_FONT_CLASS,
  resolveChatArabicFontClassName,
  resolveChatFontClassName,
} from "../../../../lib/chatFont";
import { shouldSkipFileChargeConfirm } from "../../../../lib/fileChargePrefs";
import { useTranslation } from "../../../../lib/i18n";
import type { PastedContent } from "../../../../types/agent";
import { dragDropState } from "../lib/dragDropState";
import {
  FileAttachmentError,
  MAX_FILES_PER_MESSAGE,
  processAttachedFile,
} from "../lib/fileAttachment";
import {
  compressImageFile,
  ImageAttachmentError,
  MAX_IMAGES_PER_MESSAGE,
  type PendingImage,
} from "../lib/imageAttachment";
import {
  EMPTY_PASTED_CONTENT,
  extractPastedContent,
  isDuplicatePaste,
  measurePastedContent,
} from "../lib/pasteDetection";
import {
  captureScreenshot,
  isScreenCaptureSupported,
  ScreenCaptureError,
} from "../lib/screenCapture";
import { clearStash, getStash, saveStash } from "../lib/stashLocal";
import { growTextarea, handleComposerKeyDown } from "../lib/textareaBehavior";
import type { SendOptions } from "../useAgent";
import ComposerFooter from "./ComposerFooter";
import ComposerPlaceholder, { type ComposerPlaceholderTip } from "./ComposerPlaceholder";
import ComposerTray from "./ComposerTray";
import ImageAttachmentBlock from "./ImageAttachmentBlock";
import ModelButton from "./ModelButton";
import PastedContentModal from "./PastedContentModal";
import PastedContentRow from "./PastedContentRow";

const stashCardVariants = {
  enter: { opacity: 0, y: 56 },
  center: {
    opacity: 1,
    y: 0,
    transition: {
      type: "spring",
      stiffness: 330,
      damping: 23,
      mass: 0.9,
    } as const,
  },
  exit: (animated: boolean) =>
    animated
      ? {
          opacity: 0,
          y: 40,
          transition: { duration: 0.18, ease: "easeIn" } as const,
        }
      : { opacity: 0, transition: { duration: 0 } },
};

function WebSearchToggle({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <div
      role="switch"
      aria-checked={enabled}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="shrink-0 w-[20px] h-[20px] flex items-center justify-center cursor-pointer"
    >
      <motion.div
        initial={false}
        animate={{ opacity: enabled ? 1 : 0, scale: enabled ? 1 : 0.4 }}
        transition={{ type: "spring", stiffness: 500, damping: 20, mass: 0.6 }}
      >
        <CheckIcon width={18} height={18} color="var(--primary)" />
      </motion.div>
    </div>
  );
}

interface ChatInputProps {
  onSend: (text: string, options?: SendOptions) => void;
  queueFull?: boolean;
  autoFocus?: boolean;
  streaming?: boolean;
  onAbort?: () => void;
  atBottom?: boolean;

  draftKey: string;
  /** Temporary chats never write attached images to disk, not even as a draft. */
  isTemporary?: boolean;

  focusSignal?: number;

  emptyState?: boolean;

  chatJustStarted?: boolean;

  /** Reports file-sourced composer attachments, e.g. to avoid offering the same PDF page twice. */
  onFileAttachmentsChange?: (attachments: PendingFileAttachment[]) => void;
}

export interface PendingFileAttachment {
  sourceFileName: string;
  sourcePageNumber?: number;
}

export type AttachedFileResult =
  | { kind: "text"; sourceFileId: string }
  | { kind: "images"; pageNumbers: number[]; sourceFileId: string };

export interface ChatInputHandle {
  /**
   * Attaches a File exactly like the "Add files" picker would  -  same
   * extraction pipeline (text vs. scanned-PDF-as-images), same tray
   * placement. For handing in a file that was not picked from disk.
   */
  attachFile: (
    file: File,
    options?: {
      requestedPdfPageNumbers?: readonly number[];
      sourceFileId?: string;
      suppressInformationalToasts?: boolean;
    },
  ) => Promise<AttachedFileResult | null>;
}

const ChatInput = forwardRef<ChatInputHandle, ChatInputProps>(function ChatInput(
  {
    onSend,
    queueFull = false,
    autoFocus,
    streaming = false,
    onAbort,
    atBottom = true,
    draftKey,
    isTemporary = false,
    focusSignal,
    emptyState = false,
    chatJustStarted = false,
    onFileAttachmentsChange,
  },
  forwardedRef,
) {
  const { t } = useTranslation();
  const { user, userProfile } = useAuth();
  const { webSearchAvailable, webSearchEnabled, onToggleWebSearch } = useAgentOutlet();
  const [value, setValue] = useState("");
  const [draftRevision] = useState(() => getStorageRevision(user?.uid ?? null));
  const ref = useRef<HTMLTextAreaElement>(null);
  /** Rotating composer tips shown in place of a static placeholder  -  see
   *  ComposerPlaceholder. `tipIndex` is owned here (not inside that
   *  component) so Tab-to-accept can read the exact same entry. Entries
   *  marked `info` are "Tip: …" hints (not prompts)  -  rendered in blue and
   *  never typed in by Tab. */
  const placeholderTips = useMemo<ComposerPlaceholderTip[]>(() => {
    const tipLabel = t("agent.placeholderTipLabel", "Tip: ");
    return [
      {
        info: true,
        text: `${tipLabel}${t("agent.placeholderTip.newLine", "Shift + Enter for a new line!")}`,
      },
      {
        text: t("agent.placeholderTip.askAnything", "Ask me anything!"),
      },
      {
        text: t("agent.placeholderTip.summarizeDoc", "Summarize this document for me"),
      },
      {
        text: t(
          "agent.placeholderTip.diagramSomething",
          "Draw me a diagram of how something works",
        ),
      },
    ];
  }, [t]);
  const [tipIndex, setTipIndex] = useState(0);

  const showPlaceholderCarousel = value.length === 0;

  useEffect(() => {
    if (!showPlaceholderCarousel || placeholderTips.length <= 1) return;
    const id = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % placeholderTips.length);
    }, 4000);
    return () => window.clearInterval(id);
  }, [showPlaceholderCarousel, placeholderTips.length]);

  const [pendingPastes, setPendingPastes] = useState<PastedContent[]>([]);
  const [editingPasteId, setEditingPasteId] = useState<string | null>(null);

  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);

  const [isProcessingFiles, setIsProcessingFiles] = useState(false);

  const [chargeConfirmRequest, setChargeConfirmRequest] = useState<FileChargeConfirmRequest | null>(
    null,
  );
  const chargeConfirmResolveRef = useRef<((ok: boolean) => void) | null>(null);

  function confirmFileCharge(
    fileName: string,
    reason: FileChargeConfirmRequest["reason"],
  ): Promise<boolean> {
    if (shouldSkipFileChargeConfirm()) return Promise.resolve(true);
    return new Promise((resolve) => {
      chargeConfirmResolveRef.current = resolve;
      setChargeConfirmRequest({ fileName, reason });
    });
  }

  function resolveChargeConfirm(ok: boolean) {
    chargeConfirmResolveRef.current?.(ok);
    chargeConfirmResolveRef.current = null;
    setChargeConfirmRequest(null);
  }

  const [isCapturingScreenshot, setIsCapturingScreenshot] = useState(false);

  const [screenshotSupported, setScreenshotSupported] = useState(false);
  useEffect(() => {
    setScreenshotSupported(isScreenCaptureSupported());
  }, []);

  const attachInputRef = useRef<HTMLInputElement>(null);

  const pendingFileCount = useMemo(() => {
    const ids = new Set<string>();
    for (const p of pendingPastes) if (p.sourceFileId) ids.add(p.sourceFileId);
    for (const img of pendingImages) if (img.sourceFileId) ids.add(img.sourceFileId);
    return ids.size;
  }, [pendingPastes, pendingImages]);

  useEffect(() => {
    const attachments: PendingFileAttachment[] = [
      ...pendingPastes.flatMap((paste) =>
        paste.sourceFileName ? [{ sourceFileName: paste.sourceFileName }] : [],
      ),
      ...pendingImages.flatMap((image) =>
        image.sourceFileName
          ? [
              {
                sourceFileName: image.sourceFileName,
                sourcePageNumber: image.sourcePageNumber,
              },
            ]
          : [],
      ),
    ];
    onFileAttachmentsChange?.(attachments);
  }, [pendingPastes, pendingImages, onFileAttachmentsChange]);

  const [stash, setStash] = useState<PastedContent | null>(null);

  const [stashExitAnimated, setStashExitAnimated] = useState(false);

  const [trayInstantClose, setTrayInstantClose] = useState(false);
  const [overwriteConfirmOpen, setOverwriteConfirmOpen] = useState(false);
  const pendingOverwriteTextRef = useRef("");

  useEffect(() => {
    if (!trayInstantClose) return;
    setTrayInstantClose(false);
  }, [trayInstantClose]);

  const isDraggingFiles = useSyncExternalStore(
    dragDropState.subscribe,
    dragDropState.getSnapshot,
    dragDropState.getSnapshot,
  );
  const [isHandlingDrop, setIsHandlingDrop] = useState(false);
  const showDropOverlay = isDraggingFiles || isHandlingDrop;

  const [showGradient, setShowGradient] = useState(() => emptyState || chatJustStarted);

  useEffect(() => {
    if (emptyState || !chatJustStarted) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setShowGradient(false));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  useEffect(() => {
    if (!focusSignal) return;
    ref.current?.focus();
  }, [focusSignal]);

  const attachItems = useMemo<MshDropdownItem[]>(
    () => [
      {
        key: "attach",
        render: (close) => (
          <button
            type="button"
            disabled={isProcessingFiles}
            onClick={() => {
              openAttachPicker();
              close();
            }}
            className={[
              "w-full flex items-center justify-between gap-[30px]",
              "h-[48px] md:h-[34px] px-[16px] md:px-[8px] rounded-[18px] md:rounded-[12px]",
              "font-[500] text-start outline-none",
              "transition-all duration-100 active:scale-[0.98] md:active:scale-100",
              isProcessingFiles
                ? "opacity-40 cursor-not-allowed"
                : "cursor-pointer hover:bg-[var(--focus)] active:bg-[var(--secondary-focus)] md:active:bg-[var(--focus)]",
            ].join(" ")}
          >
            <div className="w-auto items-center justify-start flex gap-[8px]">
              <ClipIcon width={22} height={22} color="var(--color)" />
              <span className="text-[16px] text-[var(--black)] truncate pr-[4px]">
                {isProcessingFiles
                  ? t("agent.fileProcessing", "Reading…")
                  : t("agent.addFilesOrPhotos", "Add photos or files")}
              </span>
            </div>
          </button>
        ),
      },
      ...(screenshotSupported
        ? [
            {
              key: "screenshot",
              render: (close: () => void) => (
                <button
                  type="button"
                  disabled={isCapturingScreenshot}
                  onClick={() => {
                    openScreenshotCapture();
                    close();
                  }}
                  className={[
                    "w-full flex items-center gap-[8px]",
                    "h-[48px] md:h-[34px] px-[16px] md:px-[8px] rounded-[18px] md:rounded-[12px]",
                    "font-[500] text-start outline-none",
                    "transition-all duration-100 active:scale-[0.98] md:active:scale-100",
                    isCapturingScreenshot
                      ? "opacity-40 cursor-not-allowed"
                      : "cursor-pointer hover:bg-[var(--focus)] active:bg-[var(--secondary-focus)] md:active:bg-[var(--focus)]",
                  ].join(" ")}
                >
                  <ScreenshotIcon width={21} height={21} color="var(--color)" />
                  <span className="text-[16px] text-[var(--black)] truncate pr-[4px]">
                    {isCapturingScreenshot
                      ? t("agent.screenshotCapturing", "Capturing…")
                      : t("agent.takeScreenshot", "Take a screenshot")}
                  </span>
                </button>
              ),
            },
          ]
        : []),
      ...(webSearchAvailable
        ? [
            { key: "sep-websearch", separator: true as const },
            {
              key: "websearch",
              label: <span className="text-[15px]">{t("agent.webSearch", "Web Search")}</span>,
              icon: <SearchIcon color="var(--color)" width={24} height={24} />,
              desktopIconSize: 20,
              mobileIconSize: 20,
              keepOpen: true,
              noClickEffect: true,
              badge: <WebSearchToggle enabled={webSearchEnabled} onToggle={onToggleWebSearch} />,
              onClick: onToggleWebSearch,
            },
          ]
        : []),
    ],
    [
      t,
      isProcessingFiles,
      openAttachPicker,
      screenshotSupported,
      isCapturingScreenshot,
      openScreenshotCapture,
      webSearchAvailable,
      webSearchEnabled,
      onToggleWebSearch,
    ],
  );

  const grow = () => {
    const el = ref.current;
    if (!el) return;
    growTextarea(el);
  };

  const loadedDraftRef = useRef(false);
  const draftWarnedRef = useRef(false);
  const warnDraftSaveFailed = () => {
    if (draftWarnedRef.current) return;
    draftWarnedRef.current = true;
    candyBarState.show({
      message: t(
        "agent.draftSaveFailed",
        "We couldn't save your draft on this device. It might be gone if you refresh.",
      ),
      closeLabel: t("common.close"),
      duration: 4000,
    });
  };

  useEffect(() => {
    loadedDraftRef.current = false;
    if (!user) {
      setValue("");
      setPendingPastes([]);
      setPendingImages([]);
      return;
    }
    let cancelled = false;
    const before = latestDraftRef.current;
    (async () => {
      const [draft, pastedDraft, imageDraft] = await Promise.all([
        getDraft(user.uid, draftKey),
        getPastedDraft(user.uid, draftKey),
        getImageDraft<PendingImage>(user.uid, draftKey),
      ]);
      if (cancelled) return;
      // Reading the draft takes a moment. Anything added meanwhile belongs after it, never under it.
      setValue((current) => (current === before.value ? draft : draft + current));
      setPendingPastes((current) =>
        current === before.pendingPastes ? pastedDraft : [...pastedDraft, ...current],
      );
      setPendingImages((current) =>
        current === before.pendingImages ? imageDraft : [...imageDraft, ...current],
      );
      loadedDraftRef.current = true;
      requestAnimationFrame(grow);
    })();
    return () => {
      cancelled = true;
    };
  }, [draftKey, user]);

  useEffect(() => {
    if (!user || !loadedDraftRef.current) return;
    const timer = window.setTimeout(() => {
      void saveDraft(user.uid, draftKey, value, draftRevision).then((ok) => {
        if (!ok) warnDraftSaveFailed();
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [value, draftKey, user]);

  useEffect(() => {
    if (!user || !loadedDraftRef.current) return;
    void savePastedDraft(user.uid, draftKey, pendingPastes, draftRevision).then((ok) => {
      if (!ok) warnDraftSaveFailed();
    });
  }, [pendingPastes, draftKey, user]);

  useEffect(() => {
    if (!user || !loadedDraftRef.current || isTemporary) return;
    void saveImageDraft(user.uid, draftKey, pendingImages, draftRevision).then((ok) => {
      if (!ok) warnDraftSaveFailed();
    });
  }, [pendingImages, draftKey, user, isTemporary]);

  const latestDraftRef = useRef({ value, pendingPastes, pendingImages });
  latestDraftRef.current = { value, pendingPastes, pendingImages };
  useEffect(() => {
    if (!user) return;
    const flush = () => {
      if (!loadedDraftRef.current) return;
      const latest = latestDraftRef.current;
      void saveDraft(user.uid, draftKey, latest.value, draftRevision);
      void savePastedDraft(user.uid, draftKey, latest.pendingPastes, draftRevision);
      if (!isTemporary)
        void saveImageDraft(user.uid, draftKey, latest.pendingImages, draftRevision);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [draftKey, user?.uid, draftRevision, isTemporary]);

  const stashWarnedRef = useRef(false);
  const warnStashSaveFailed = () => {
    if (stashWarnedRef.current) return;
    stashWarnedRef.current = true;
    candyBarState.show({
      message: t(
        "agent.stashSaveFailed",
        "We couldn't save your stash on this device. It might be gone if you refresh.",
      ),
      closeLabel: t("common.close"),
      duration: 4000,
    });
  };

  useEffect(() => {
    if (!user) {
      setStash(null);
      return;
    }
    setStash(getStash(user.uid, draftKey));
  }, [draftKey, user]);

  const persistStash = (next: PastedContent | null) => {
    setStash(next);
    if (!user) return;
    const ok = next ? saveStash(user.uid, draftKey, next) : clearStash(user.uid, draftKey);
    if (!ok) warnStashSaveFailed();
  };

  const stashCurrent = (text: string) => {
    setStashExitAnimated(false);
    persistStash(measurePastedContent(text, crypto.randomUUID()));
    setValue("");
    if (user) void saveDraft(user.uid, draftKey, "", draftRevision);
    requestAnimationFrame(grow);
  };

  const restoreStash = () => {
    if (!stash) return;
    setStashExitAnimated(false);
    if (pendingPastes.length === 0) setTrayInstantClose(true);
    setValue(stash.text);
    persistStash(null);
    requestAnimationFrame(() => {
      grow();
      ref.current?.focus();
    });
  };

  const discardStash = () => {
    setStashExitAnimated(true);
    persistStash(null);
  };

  /** Ctrl/Cmd+S, textarea-focused only  -  stashes the box, or toggles it back when the box is empty. */
  const handleStashShortcut = () => {
    const trimmed = value.trim();
    if (stash) {
      if (trimmed.length === 0) {
        restoreStash();
      } else {
        pendingOverwriteTextRef.current = value;
        setOverwriteConfirmOpen(true);
      }
      return;
    }
    if (trimmed.length === 0) return;
    stashCurrent(value);
  };

  useEffect(() => {
    const handler = (e: globalThis.KeyboardEvent) => {
      const active = document.activeElement;
      const tag = (active as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      if ((active as HTMLElement)?.isContentEditable) return;
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      setValue((prev) => prev + e.key);
      ref.current?.focus();
      requestAnimationFrame(grow);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  /** Resolves the toast copy for a failed image attach, based on why it failed. */
  function imageErrorCopy(err: unknown): { key: string; fallback: string } {
    if (err instanceof ImageAttachmentError) {
      if (err.code === "too_large") {
        return {
          key: "agent.imageTooLarge",
          fallback: "That image is too large to attach.",
        };
      }
      if (err.code === "invalid_type") {
        return {
          key: "agent.imageInvalidType",
          fallback: "Please select a valid image file.",
        };
      }
    }
    return {
      key: "agent.imageProcessingFailed",
      fallback: "We couldn't process that image. Please try another.",
    };
  }

  /** Resolves the toast copy for a failed screenshot capture, based on why it failed. */
  function screenshotErrorCopy(err: unknown): {
    key: string;
    fallback: string;
  } {
    if (err instanceof ScreenCaptureError && err.code === "unsupported") {
      return {
        key: "agent.screenshotUnsupported",
        fallback: "Screenshots aren't supported on this device.",
      };
    }
    return {
      key: "agent.screenshotFailed",
      fallback: "We couldn't capture a screenshot. Please try again.",
    };
  }

  /** Resolves the toast copy for a failed file attach, based on why it failed. */
  function fileErrorCopy(err: unknown): { key: string; fallback: string } {
    if (err instanceof FileAttachmentError) {
      switch (err.code) {
        case "too_large":
          return {
            key: "agent.fileTooLarge",
            fallback: "That file is too large to attach.",
          };
        case "invalid_type":
          return {
            key: "agent.fileInvalidType",
            fallback: "Please choose a .txt, .docx, .pptx, or .pdf file.",
          };
        case "legacy_format":
          return {
            key: "agent.fileLegacyFormat",
            fallback:
              "That older Word/PowerPoint format isn't supported  -  please save it as .docx/.pptx and try again.",
          };
        case "encrypted":
          return {
            key: "agent.fileEncrypted",
            fallback: "This PDF is password-protected. Please remove the password and try again.",
          };
        case "empty":
          return {
            key: "agent.fileEmpty",
            fallback: "That file doesn't seem to have any content in it.",
          };
        case "image_slots_full":
          return {
            key: "agent.fileImageSlotsFull",
            fallback:
              "This looks like a scanned document, but you've already reached the image limit for this message.",
          };
      }
    }
    return {
      key: "agent.fileProcessingFailed",
      fallback: "We couldn't process that file. Please try another.",
    };
  }

  function openAttachPicker() {
    const imageAtMessageCap = pendingImages.length >= MAX_IMAGES_PER_MESSAGE;
    const fileAtMessageCap = pendingFileCount >= MAX_FILES_PER_MESSAGE;

    if (imageAtMessageCap && fileAtMessageCap) {
      candyBarState.show({
        message: t(
          "agent.imageAttachLimitPerMessage",
          "You can attach up to {{max}} images per message.",
          { max: MAX_IMAGES_PER_MESSAGE },
        ),
        closeLabel: t("common.close"),
      });
      return;
    }

    attachInputRef.current?.click();
  }

  function openScreenshotCapture() {
    if (pendingImages.length >= MAX_IMAGES_PER_MESSAGE) {
      candyBarState.show({
        message: t(
          "agent.imageAttachLimitPerMessage",
          "You can attach up to {{max}} images per message.",
          { max: MAX_IMAGES_PER_MESSAGE },
        ),
        closeLabel: t("common.close"),
      });
      return;
    }

    setIsCapturingScreenshot(true);
    captureScreenshot()
      .then((image) => {
        setPendingImages((prev) =>
          prev.length >= MAX_IMAGES_PER_MESSAGE ? prev : [...prev, image],
        );
      })
      .catch((err) => {
        if (err instanceof ScreenCaptureError && err.code === "cancelled") return;
        const { key, fallback } = screenshotErrorCopy(err);
        candyBarState.show({
          message: t(key, fallback),
          closeLabel: t("common.close"),
        });
      })
      .finally(() => setIsCapturingScreenshot(false));
  }

  async function processIncomingFiles(
    files: File[],
    options?: {
      requestedPdfPageNumbers?: readonly number[];
      sourceFileId?: string;
      suppressInformationalToasts?: boolean;
    },
  ): Promise<AttachedFileResult | null> {
    if (files.length === 0) return null;

    let attachedFileResult: AttachedFileResult | null = null;

    const imageFiles = files.filter((f) => f.type.startsWith("image/"));
    const docFiles = files.filter((f) => !f.type.startsWith("image/"));

    let imageSlotsUsed = pendingImages.length;

    if (imageFiles.length > 0) {
      const remainingPerMessage = MAX_IMAGES_PER_MESSAGE - imageSlotsUsed;
      const allowedCount = Math.max(0, remainingPerMessage);
      const toProcess = imageFiles.slice(0, allowedCount);
      if (imageFiles.length > toProcess.length) {
        candyBarState.show({
          message: t(
            "agent.imageAttachLimitPerMessage",
            "You can attach up to {{max}} images per message.",
            { max: MAX_IMAGES_PER_MESSAGE },
          ),
          closeLabel: t("common.close"),
        });
      }

      for (const file of toProcess) {
        try {
          const compressed = await compressImageFile(file);
          imageSlotsUsed += 1;
          setPendingImages((prev) =>
            prev.length >= MAX_IMAGES_PER_MESSAGE ? prev : [...prev, compressed],
          );
        } catch (err) {
          const { key, fallback } = imageErrorCopy(err);
          candyBarState.show({
            message: t(key, fallback),
            closeLabel: t("common.close"),
          });
        }
      }
    }

    if (docFiles.length === 0) return attachedFileResult;

    const remainingPerMessage = MAX_FILES_PER_MESSAGE - pendingFileCount;
    const allowedCount = Math.max(0, remainingPerMessage);
    const toProcess = docFiles.slice(0, allowedCount);
    if (docFiles.length > toProcess.length) {
      candyBarState.show({
        message: t(
          "agent.fileAttachLimitPerMessage",
          "You can attach up to {{max}} files per message.",
          { max: MAX_FILES_PER_MESSAGE },
        ),
        closeLabel: t("common.close"),
      });
    }
    if (toProcess.length === 0) return attachedFileResult;

    setIsProcessingFiles(true);
    try {
      for (const file of toProcess) {
        try {
          const remainingImageSlots = Math.max(0, MAX_IMAGES_PER_MESSAGE - imageSlotsUsed);
          const result = await processAttachedFile(
            file,
            remainingImageSlots,
            options?.requestedPdfPageNumbers,
            options?.sourceFileId,
          );

          if (result.chargeable) {
            const proceed = await confirmFileCharge(
              file.name,
              result.kind === "images" ? "vision" : "text",
            );
            if (!proceed) continue;
          }

          if (result.kind === "text") {
            setPendingPastes((prev) => [...prev, result.pastedContent]);
            attachedFileResult = {
              kind: "text",
              sourceFileId: result.pastedContent.sourceFileId ?? "",
            };
            if (result.truncatedChars && !options?.suppressInformationalToasts) {
              candyBarState.show({
                message: t(
                  "agent.fileTextTruncated",
                  "That document is long  -  only the first part was attached.",
                ),
                closeLabel: t("common.close"),
              });
            }
            if (result.truncatedPages && !options?.suppressInformationalToasts) {
              candyBarState.show({
                message: t(
                  "agent.filePagesTruncated",
                  "That document has a lot of pages  -  only the first ones were read.",
                ),
                closeLabel: t("common.close"),
              });
            }
          } else {
            imageSlotsUsed += result.images.length;
            setPendingImages((prev) => [...prev, ...result.images]);
            attachedFileResult = {
              kind: "images",
              pageNumbers: result.images.flatMap((image) =>
                image.sourcePageNumber === undefined ? [] : [image.sourcePageNumber],
              ),
              sourceFileId: result.images[0]?.sourceFileId ?? "",
            };
            if (!options?.suppressInformationalToasts) {
              candyBarState.show({
                message: t(
                  "agent.fileScannedFallback",
                  "That looks like a scanned document  -  sending the first {{count}} page(s) as images instead.",
                  { count: result.images.length },
                ),
                closeLabel: t("common.close"),
              });
              if (result.truncatedPages) {
                candyBarState.show({
                  message: t(
                    "agent.filePagesTruncated",
                    "That document has a lot of pages  -  only the first ones were read.",
                  ),
                  closeLabel: t("common.close"),
                });
              }
            }
          }
        } catch (err) {
          const { key, fallback } = fileErrorCopy(err);
          candyBarState.show({
            message: t(key, fallback),
            closeLabel: t("common.close"),
          });
        }
      }
    } finally {
      setIsProcessingFiles(false);
    }
    return attachedFileResult;
  }

  async function handleAttachFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    await processIncomingFiles(files);
  }

  const processIncomingFilesRef = useRef(processIncomingFiles);
  processIncomingFilesRef.current = processIncomingFiles;

  useImperativeHandle(
    forwardedRef,
    () => ({
      attachFile: (file, options) => processIncomingFilesRef.current([file], options),
    }),
    [],
  );

  useEffect(() => {
    return dragDropState.registerDropHandler((files) => {
      setIsHandlingDrop(true);
      void processIncomingFilesRef.current(files).finally(() => setIsHandlingDrop(false));
    });
  }, []);

  const tryAddPastedContent = (extracted: PastedContent) => {
    if (isDuplicatePaste(pendingPastes, extracted.text)) {
      candyBarState.show({
        message: t(
          "agent.pasteDuplicate",
          "You've already pasted this. To save your usage, it won't be added again.",
        ),
        closeLabel: t("common.close"),
      });
      return;
    }
    setPendingPastes((prev) => [...prev, extracted]);
  };

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const active = document.activeElement;
      const tag = (active as HTMLElement)?.tagName?.toLowerCase();
      const isTypable =
        tag === "input" || tag === "textarea" || (active as HTMLElement)?.isContentEditable;
      if (isTypable) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length > 0) {
        e.preventDefault();
        ref.current?.focus();
        void processIncomingFilesRef.current(files);
        return;
      }
      const text = e.clipboardData?.getData("text");
      if (!text) return;
      const el = ref.current;
      if (!el) return;
      e.preventDefault();
      const extracted = extractPastedContent(text);
      if (extracted) {
        tryAddPastedContent(extracted);
        el.focus();
        return;
      }
      const start = el.selectionStart ?? value.length;
      const end = el.selectionEnd ?? value.length;
      el.focus();
      setValue((prev) => prev.slice(0, start) + text + prev.slice(end));
      requestAnimationFrame(() => {
        const pos = start + text.length;
        el.setSelectionRange(pos, pos);
        grow();
      });
    };
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [value, pendingPastes, t]);

  const handleTextareaPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData.files ?? []);
    if (files.length > 0) {
      e.preventDefault();
      void processIncomingFilesRef.current(files);
      return;
    }
    const text = e.clipboardData.getData("text");
    if (!text) return;
    const extracted = extractPastedContent(text);
    if (!extracted) return;
    e.preventDefault();
    tryAddPastedContent(extracted);
  };

  const submit = (): boolean => {
    const trimmed = value.trim();
    if ((!trimmed && pendingPastes.length === 0 && pendingImages.length === 0) || queueFull)
      return false;

    // Sending can replace the empty composer immediately. Its unmount flush
    // must see the cleared draft, even before React renders these updates.
    latestDraftRef.current = { value: "", pendingPastes: [], pendingImages: [] };
    setValue("");
    setPendingPastes([]);
    setPendingImages([]);
    if (user) {
      void saveDraft(user.uid, draftKey, "", draftRevision);
      void savePastedDraft(user.uid, draftKey, [], draftRevision);
      void saveImageDraft(user.uid, draftKey, [], draftRevision);
    }
    onSend(trimmed, {
      modelId: "default",
      webSearch: webSearchEnabled,
      pastedContents: pendingPastes.length ? pendingPastes : undefined,
      images: pendingImages.length ? pendingImages : undefined,
    });
    requestAnimationFrame(grow);
    return true;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      handleStashShortcut();
      return;
    }
    if (e.key === "Tab" && !e.shiftKey && showPlaceholderCarousel) {
      const tip = placeholderTips[tipIndex % placeholderTips.length];
      if (tip && !tip.info) {
        e.preventDefault();
        setValue(tip.text);
        requestAnimationFrame(() => {
          grow();
          ref.current?.setSelectionRange(tip.text.length, tip.text.length);
        });
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
      return;
    }
    handleComposerKeyDown(e, value, setValue, grow);
  };

  const canSend =
    (value.trim().length > 0 || pendingPastes.length > 0 || pendingImages.length > 0) && !queueFull;
  const sendButtonMode: "send" | "disabled" = canSend ? "send" : "disabled";

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // Clicks inside a menu opened from here also arrive, although it is drawn elsewhere.
    if (!e.currentTarget.contains(e.target as Node)) return;
    if ((e.target as HTMLElement).closest("button, [role='button']")) return;
    ref.current?.focus();
  };

  return (
    <div className="relative z-[8] w-full">
      <ComposerTray
        visible={pendingPastes.length > 0 || pendingImages.length > 0 || !!stash || showDropOverlay}
        instantExit={trayInstantClose}
      >
        <div className="relative w-full min-h-[92px]">
          <motion.div
            animate={{ opacity: showDropOverlay ? 0 : 1 }}
            transition={{ duration: 0.18, ease: "easeInOut" }}
            style={{ pointerEvents: showDropOverlay ? "none" : "auto" }}
            className="w-full"
          >
            <MshScrollRow>
              <AnimatePresence>
                {pendingImages.map((img, imgIndex) => (
                  <motion.div
                    key={img.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{
                      opacity: 0,
                      scale: 0.9,
                      transition: { duration: 0.15, ease: "easeIn" },
                    }}
                    transition={{
                      type: "spring",
                      stiffness: 420,
                      damping: 30,
                      mass: 0.7,
                    }}
                    className="shrink-0"
                  >
                    <ImageAttachmentBlock
                      name={img.name}
                      dataUrl={img.dataUrl}
                      siblings={pendingImages}
                      index={imgIndex}
                      onRemove={() =>
                        setPendingImages((prev) => prev.filter((p) => p.id !== img.id))
                      }
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
              <AnimatePresence custom={stashExitAnimated}>
                {stash && (
                  <motion.div
                    key="stash-card"
                    variants={stashCardVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="shrink-0"
                    style={{ willChange: "transform, opacity" }}
                  >
                    <PastedContentRow
                      items={[stash]}
                      variant="stash"
                      icon={
                        <span className="text-[var(--white)] flex items-center justify-center">
                          <StashIcon width={20} height={20} />
                        </span>
                      }
                      subtitle={t("agent.stashClickRestore", "Click to bring it back into the box")}
                      removeAriaLabel={t("agent.discardStash", "Discard stash")}
                      onOpen={() => restoreStash()}
                      onRemove={() => discardStash()}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
              <PastedContentRow
                items={pendingPastes}
                variant="pending"
                onOpen={(id) => setEditingPasteId(id)}
                onRemove={(id) => setPendingPastes((prev) => prev.filter((p) => p.id !== id))}
              />
            </MshScrollRow>
          </motion.div>

          <AnimatePresence>
            {showDropOverlay && (
              <motion.div
                key="drop-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: "easeInOut" }}
                className="absolute inset-0 flex flex-col items-center justify-center gap-[4px] py-[14px] pointer-events-none"
              >
                <DropIcon width={26} height={26} color="var(--color)" />
                <p className="text-[16px] font-[500] text-[var(--black)]">
                  {t("agent.dropFilesHere", "Drop to add to your message")}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </ComposerTray>

      <div className="relative w-full h-auto items-center justify-center flex rounded-[27px]">
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-[26px] pointer-events-none transition-opacity duration-300 ease-out"
          style={{
            opacity: showGradient ? 1 : 0,
            background: `linear-gradient(
            124deg,
            var(--secondary-focus),
            transparent,
            transparent,
            var(--secondary-focus),
            var(--secondary-focus)
          )`,
          }}
        />
        <div
          onClick={handleContainerClick}
          className={`relative z-[1] w-full bg-[var(--solid)] focus-within:border-[var(--secondary-hover)] shadow-[0px_4px_14px_#00000020] transition-all duration-300 ease-out rounded-[24px] px-[12px] pr-[14px] py-[10px] cursor-text flex items-end gap-[8px] @max-[700px]:flex-col @max-[700px]:items-stretch @max-[700px]:gap-[6px] ${
            showGradient
              ? "m-[2.5px] mx-[2.5px] border border-transparent"
              : "m-0 border border-[var(--border)]"
          }`}
        >
          <div className="agent-toolbar flex items-center shrink-0 @max-[700px]:hidden">
            <MshDropdown
              title={t("agent.addAttachment", "Add")}
              align="start"
              items={attachItems}
              trigger={(isOpen) => (
                <button
                  type="button"
                  aria-label="Attach"
                  className={`shrink-0 w-[42px] h-[34px] flex items-center justify-center rounded-[14px] transition-colors duration-150 ${
                    isOpen ? "bg-[var(--secondary-focus)]" : "hover:bg-[var(--focus)]"
                  }`}
                >
                  <span
                    className="flex items-center justify-center transition-transform duration-200 ease-out"
                    style={{
                      transform: isOpen ? "rotate(45deg)" : "rotate(0deg)",
                    }}
                  >
                    <AddIcon color="var(--black)" width={28} height={28} />
                  </span>
                </button>
              )}
            />
          </div>

          <div
            className={`relative flex-1 min-w-0 @max-[700px]:w-full ${resolveChatFontClassName(userProfile?.agentChatFont)} ${resolveChatArabicFontClassName(userProfile?.agentChatArabicFont)} ${CHAT_MIXED_FONT_CLASS}`}
          >
            <textarea
              ref={ref}
              rows={1}
              value={value}
              autoFocus={autoFocus}
              onChange={(e) => {
                setValue(e.target.value);
                grow();
              }}
              onKeyDown={onKeyDown}
              onPaste={handleTextareaPaste}
              aria-label={
                showPlaceholderCarousel
                  ? t("agent.inputPlaceholder", "Ask {{assistant}} anything…")
                  : undefined
              }
              className="relative z-[1] block w-full resize-none bg-transparent text-[16px] font-[500] text-[var(--primary)] placeholder:text-[var(--gray)] focus:placeholder:opacity-0 leading-[1.5] max-h-[400px] overscroll-contain py-[5px] outline-none focus:outline-none"
            />
            <ComposerPlaceholder
              tips={placeholderTips}
              index={tipIndex}
              active={showPlaceholderCarousel}
            />
          </div>

          <div className="flex items-center pb-[1px] shrink-0 @max-[700px]:hidden">
            {emptyState && (
              <div className="flex me-[8px]">
                <ModelButton variant="composer" />
              </div>
            )}
            <div
              aria-hidden={!streaming}
              className="overflow-hidden shrink-0 transition-[width,margin] duration-200 ease-out"
              style={{
                width: streaming ? "40px" : "0px",
                marginInlineEnd: streaming ? "8px" : "0px",
              }}
            >
              <MshTooltip label={t("agent.stop", "Stop")} side={atBottom ? "top" : "bottom"}>
                <button
                  type="button"
                  onClick={onAbort}
                  tabIndex={streaming ? 0 : -1}
                  aria-label={t("agent.stop", "Stop")}
                  className="shrink-0 w-[40px] h-[31px] flex items-center justify-center rounded-[14px] bg-[var(--error-background)] hover:bg-[var(--error-shade)] transition-[opacity,transform,background-color] duration-200 ease-out"
                  style={{
                    opacity: streaming ? 1 : 0,
                    transform: streaming ? "scale(1)" : "scale(0.9)",
                  }}
                >
                  <StopIcon color="var(--error-text)" width={18} height={18} />
                </button>
              </MshTooltip>
            </div>

            <MshTooltip label={t("agent.submit")} side={atBottom ? "top" : "bottom"}>
              <button
                type="button"
                onClick={() => submit()}
                disabled={sendButtonMode === "disabled"}
                aria-label={t("agent.send", "Send")}
                className={`outline-none shrink-0 w-[40px] h-[31px] flex items-center justify-center rounded-[14px] transition-all duration-200 ${
                  sendButtonMode === "send"
                    ? "bg-[var(--color)] hover:bg-[var(--color-shade)]"
                    : "bg-[var(--focus)] cursor-not-allowed"
                }`}
              >
                <ArrowUp
                  className="w-[20px] h-[20px]"
                  color={sendButtonMode === "send" ? "var(--white)" : "var(--gray)"}
                />
              </button>
            </MshTooltip>
          </div>

          <div className="hidden @max-[700px]:flex items-center justify-between">
            <MshDropdown
              title={t("agent.addAttachment", "Add")}
              align="start"
              items={attachItems}
              trigger={(isOpen) => (
                <button
                  type="button"
                  aria-label="Attach"
                  className={`shrink-0 w-[34px] h-[34px] flex items-center justify-center rounded-full transition-colors duration-150 ${
                    isOpen ? "bg-[var(--secondary-focus)]" : "hover:bg-[var(--focus)]"
                  }`}
                >
                  <span
                    className="flex items-center justify-center transition-transform duration-200 ease-out"
                    style={{
                      transform: isOpen ? "rotate(45deg)" : "rotate(0deg)",
                    }}
                  >
                    <AddIcon color="var(--black)" width={24} height={24} />
                  </span>
                </button>
              )}
            />
            <div className="flex items-center ms-auto min-w-0">
              {emptyState && (
                <div className="flex min-w-0 me-[8px]">
                  <ModelButton variant="composer" />
                </div>
              )}
              <div
                aria-hidden={!streaming}
                className="overflow-hidden shrink-0 transition-[width,margin] duration-200 ease-out"
                style={{
                  width: streaming ? "34px" : "0px",
                  marginInlineEnd: streaming ? "8px" : "0px",
                }}
              >
                <button
                  type="button"
                  onClick={onAbort}
                  tabIndex={streaming ? 0 : -1}
                  aria-label={t("agent.stop", "Stop")}
                  className="shrink-0 w-[34px] h-[34px] flex items-center justify-center rounded-full bg-[var(--error-background)] hover:bg-[var(--error-shade)] transition-[opacity,transform,background-color] duration-200 ease-out"
                  style={{
                    opacity: streaming ? 1 : 0,
                    transform: streaming ? "scale(1)" : "scale(0.9)",
                  }}
                >
                  <StopIcon color="var(--error-text)" width={16} height={16} />
                </button>
              </div>
              <div className="flex items-center gap-[8px]">
                <button
                  type="button"
                  onClick={() => submit()}
                  disabled={sendButtonMode === "disabled"}
                  aria-label={t("agent.send", "Send")}
                  className={`outline-none shrink-0 w-[40px] h-[30px] flex items-center justify-center rounded-full transition-all duration-200 ${
                    sendButtonMode === "send"
                      ? "bg-[var(--color)] hover:bg-[var(--color-shade)]"
                      : "bg-[var(--focus)] cursor-not-allowed"
                  }`}
                >
                  <ArrowUp
                    className="w-[20px] h-[20px]"
                    color={sendButtonMode === "send" ? "var(--white)" : "var(--gray)"}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {!emptyState && <ComposerFooter />}

      <input
        ref={attachInputRef}
        type="file"
        accept="image/*,.txt,.docx,.pptx,.pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/pdf"
        multiple
        onChange={handleAttachFilesSelected}
        className="hidden "
      />

      <PastedContentModal
        isOpen={editingPasteId !== null}
        onClose={() => setEditingPasteId(null)}
        data={pendingPastes.find((p) => p.id === editingPasteId) ?? EMPTY_PASTED_CONTENT}
        readOnly={false}
        onSave={(next) =>
          setPendingPastes((prev) => prev.map((p) => (p.id === editingPasteId ? next : p)))
        }
      />

      <MshModal
        isOpen={overwriteConfirmOpen}
        onClose={() => setOverwriteConfirmOpen(false)}
        title={t("agent.overwriteStashTitle", "Replace what's stashed?")}
      >
        <div className="flex flex-col gap-[18px] mt-[-10px]">
          <p className="text-[14px] text-[var(--gray)] font-[500]">
            {t(
              "agent.overwriteStashDesc",
              "You've already got something stashed here. Restore it first if you still need it, otherwise this will replace it with what's in the box right now.",
            )}
          </p>
          <div className="flex items-center justify-end gap-[8px]">
            <button
              type="button"
              onClick={() => setOverwriteConfirmOpen(false)}
              className="outline-none h-[34px] px-[14px] rounded-[10px] bg-[var(--hover)] border border-[var(--border)] text-[14px] font-[600] text-[var(--black)] hover:bg-[var(--focus)] transition-colors"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              onClick={() => {
                stashCurrent(pendingOverwriteTextRef.current);
                setOverwriteConfirmOpen(false);
              }}
              className="outline-none h-[34px] px-[14px] rounded-[10px] bg-[var(--error-background)] text-[var(--error-text)] text-[14px] font-[600] hover:bg-[var(--error-shade)] transition-colors"
            >
              {t("agent.overwriteStashConfirm", "Replace it")}
            </button>
          </div>
        </div>
      </MshModal>

      <FileChargeConfirmModal
        request={chargeConfirmRequest}
        onConfirm={() => resolveChargeConfirm(true)}
        onCancel={() => resolveChargeConfirm(false)}
      />
    </div>
  );
});

export default memo(ChatInput);
