import { useCallback, useEffect, useRef, useState } from "react";
import { AgentLogo } from "../../../../components/logo/AgentLogo";
import { useTranslation } from "../../../../lib/i18n";

interface AgentBlobProps {
  hidden?: boolean;
  className?: string;
}

type Tier = "greeting" | "annoyed" | "hurt";

const ANNOYED_THRESHOLD = 6;
const HURT_THRESHOLD = 12;

const TOOLTIP_FADE_MS = 260;
const TOOLTIP_AUTO_HIDE_MS = 2600;
const CALM_DOWN_MS = 6000;

const CLICK_VARIANTS: Record<string, string>[] = [
  {
    "--blob-k30": "scale(0.86) rotate(14deg)",
    "--blob-k60": "scale(1.08) rotate(-3deg)",
  },
  {
    "--blob-k30": "scale(0.86) rotate(-14deg)",
    "--blob-k60": "scale(1.08) rotate(3deg)",
  },
];

const REROLL_MIN_CLICKS = 2;
const REROLL_COOLDOWN_MS = 1000;
const REROLL_CHANCE = 0.45;

function tierForCount(count: number): Tier {
  if (count > HURT_THRESHOLD) return "hurt";
  if (count > ANNOYED_THRESHOLD) return "annoyed";
  return "greeting";
}

function pickRandom<T>(pool: readonly T[], excluding?: T): T {
  if (pool.length <= 1) return pool[0];
  let choice = pool[Math.floor(Math.random() * pool.length)];
  let guard = 0;
  while (choice === excluding && guard < 10) {
    choice = pool[Math.floor(Math.random() * pool.length)];
    guard += 1;
  }
  return choice;
}

export default function AgentBlob({ hidden = false, className = "" }: AgentBlobProps) {
  const { t } = useTranslation();

  const greetingPool = [
    t("agent.blobGreeting1", "Hey, what's up?"),
    t("agent.blobGreeting3", "Yo, need something?"),
    t("agent.blobGreeting4", "Hey hey, that's me!"),
    t("agent.blobGreeting5", "Sup? Poke me again!"),
  ];
  const annoyedPool = [
    t("agent.blobAnnoyed1", "Stop, what do you waaaaant?"),
    t("agent.blobAnnoyed3", "Okay okay, easy!"),
    t("agent.blobAnnoyed4", "Again? Seriously?"),
  ];
  const hurtPool = [
    t("agent.blobHurt1", "Ouch, that's too much."),
    t("agent.blobHurt2", "You don't mind seeing me hurt :("),
  ];

  const poolForTier = useCallback(
    (tier: Tier) => {
      if (tier === "hurt") return hurtPool;
      if (tier === "annoyed") return annoyedPool;
      return greetingPool;
    },
    [t],
  );

  const [clickCount, setClickCount] = useState(0);
  const [phrase, setPhrase] = useState(() => pickRandom(greetingPool));
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const [clickKey, setClickKey] = useState(0);
  const [clickVars, setClickVars] = useState<Record<string, string>>({});

  const tooltipVisibleRef = useRef(tooltipVisible);
  tooltipVisibleRef.current = tooltipVisible;
  const hoveredRef = useRef(false);
  const lastRerollClickCountRef = useRef(0);
  const lastRerollTimeRef = useRef(0);
  const swapTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const autoHideTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const calmDownTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(swapTimerRef.current);
      clearTimeout(autoHideTimerRef.current);
      clearTimeout(calmDownTimerRef.current);
    },
    [],
  );

  const scheduleAutoHide = useCallback(() => {
    clearTimeout(autoHideTimerRef.current);
    autoHideTimerRef.current = setTimeout(() => {
      if (!hoveredRef.current) setTooltipVisible(false);
    }, TOOLTIP_AUTO_HIDE_MS);
  }, []);

  const handleMouseEnter = useCallback(() => {
    hoveredRef.current = true;
    clearTimeout(autoHideTimerRef.current);
    setTooltipVisible(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    hoveredRef.current = false;
    setTooltipVisible(false);
  }, []);

  const handleClick = useCallback(() => {
    const nextCount = clickCount + 1;
    setClickCount(nextCount);

    clearTimeout(calmDownTimerRef.current);
    calmDownTimerRef.current = setTimeout(() => {
      setClickCount(0);
    }, CALM_DOWN_MS);

    setClickVars(CLICK_VARIANTS[Math.floor(Math.random() * CLICK_VARIANTS.length)]);
    setClickKey((k) => k + 1);

    const now = Date.now();
    const prevTier = tierForCount(clickCount);
    const nextTier = tierForCount(nextCount);
    const tierChanged = nextTier !== prevTier;
    const clicksSinceReroll = nextCount - lastRerollClickCountRef.current;
    const cooledDown = now - lastRerollTimeRef.current >= REROLL_COOLDOWN_MS;
    const eligible = clicksSinceReroll >= REROLL_MIN_CLICKS && cooledDown;
    const shouldReroll = tierChanged || (eligible && Math.random() < REROLL_CHANCE);

    clearTimeout(swapTimerRef.current);

    if (!shouldReroll) {
      setTooltipVisible(true);
      scheduleAutoHide();
      return;
    }

    lastRerollClickCountRef.current = nextCount;
    lastRerollTimeRef.current = now;
    const nextPool = poolForTier(nextTier);

    if (tooltipVisibleRef.current) {
      setTooltipVisible(false);
      swapTimerRef.current = setTimeout(() => {
        setPhrase((prev) => pickRandom(nextPool, prev));
        setTooltipVisible(true);
        scheduleAutoHide();
      }, TOOLTIP_FADE_MS);
    } else {
      setPhrase((prev) => pickRandom(nextPool, prev));
      setTooltipVisible(true);
      scheduleAutoHide();
    }
  }, [clickCount, poolForTier, scheduleAutoHide]);

  return (
    <div
      className={`relative inline-flex shrink-0 transition-opacity duration-700 ease-in-out motion-reduce:transition-none ${className}`}
      style={{
        opacity: hidden ? 0 : 1,
        pointerEvents: hidden ? "none" : "auto",
      }}
    >
      <button
        type="button"
        aria-label={t("agent.blobAriaLabel", "Poke {{assistant}}")}
        onClick={handleClick}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        tabIndex={hidden ? -1 : 0}
        className="outline-none cursor-pointer select-none w-[52px] h-[52px] flex items-center justify-center"
      >
        <span
          key={clickKey}
          className={`flex items-center justify-center ${clickCount > 0 ? "agent-blob-click-anim" : ""}`}
          style={clickVars as React.CSSProperties}
        >
          <AgentLogo className="w-[34px] h-[34px] object-contain" />
        </span>
      </button>

      <div
        role="status"
        aria-live="polite"
        className="absolute top-1/2 whitespace-nowrap bg-[var(--solid)] border border-[var(--border)] text-[var(--black)] shadow-md px-[12px] py-[7px] rounded-[12px] text-[14px] font-[500] pointer-events-none transition-[opacity,transform] duration-[260ms] ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none"
        style={{
          insetInlineStart: "calc(100% + 4px)",
          opacity: tooltipVisible ? 1 : 0,
          transform: `translateY(-50%) scale(${tooltipVisible ? 1 : 0.96})`,
        }}
      >
        {phrase}
      </div>
    </div>
  );
}
