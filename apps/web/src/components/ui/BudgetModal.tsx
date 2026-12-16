import { useTranslation } from "../../lib/i18n";
import { MshModal } from "./MshModal";

interface BudgetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function BudgetModal({ isOpen, onClose }: BudgetModalProps) {
  const { t } = useTranslation();

  return (
    <MshModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("agent.budgetModalTitle")}
      footer={
        <div className="flex items-center justify-end px-[20px] pb-[20px]">
          <button
            type="button"
            onClick={onClose}
            className="outline-none h-[36px] px-[18px] rounded-[12px] bg-[var(--color)] text-[14px] font-[600] text-[var(--white)] hover:bg-[var(--color-shade)] focus:bg-[var(--color-shade)] transition-colors"
          >
            {t("agent.budgetModalOkay")}
          </button>
        </div>
      }
    >
      <p className="text-[15px] font-[500] text-[var(--black)] leading-[1.6]">
        {t("agent.budgetModalBody")}
      </p>
    </MshModal>
  );
}
