import type { Conversation } from "@marsh002/core";
import { DeleteIcon, EditIcon, MoreIcon } from "./Icons";
import { MshDropdown, MshTooltip } from "./msh";

interface Props {
  conversation: Conversation;
  onRename: (conversation: Conversation) => void;
  onDelete: (conversation: Conversation) => void;
}

/** The "..." menu on a sidebar row. */
export function ChatRowMenu({ conversation, onRename, onDelete }: Props) {
  return (
    <MshDropdown
      align="end"
      title={conversation.title}
      showCancel
      items={[
        {
          key: "rename",
          label: "Rename",
          icon: <EditIcon />,
          onClick: () => onRename(conversation),
        },
        { key: "sep", separator: true },
        {
          key: "delete",
          label: "Delete",
          icon: <DeleteIcon />,
          variant: "destructive",
          onClick: () => onDelete(conversation),
        },
      ]}
      trigger={(isOpen) => (
        <MshTooltip label="More" forceHide={isOpen}>
          <button
            type="button"
            aria-label={`Options for ${conversation.title}`}
            className="flex size-[26px] items-center justify-center rounded-full text-[var(--gray)] transition-colors hover:bg-[var(--focus)] hover:text-[var(--black)]"
          >
            <MoreIcon size={16} />
          </button>
        </MshTooltip>
      )}
    />
  );
}
