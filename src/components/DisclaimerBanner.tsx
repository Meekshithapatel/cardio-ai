import { Info } from 'lucide-react';

interface DisclaimerBannerProps {
  compact?: boolean;
}

export function DisclaimerBanner({ compact = false }: DisclaimerBannerProps) {
  return (
    <div
      role="note"
      className={`border border-[#D8E6F2] bg-[#F1F6FB] rounded-xl flex items-start gap-3 ${
        compact ? 'px-4 py-3 text-xs' : 'px-5 py-4 text-sm'
      } text-[#1E3A56]`}
    >
      <Info className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
      <p className="leading-relaxed">
        <strong className="font-semibold text-[#0F2942]">Academic Medical Disclaimer:</strong>{' '}
        This system is an educational decision-support prototype trained on historical clinical
        records for research and demonstration. It does not provide medical advice, diagnosis, or
        treatment. Always consult a qualified healthcare professional for clinical evaluation.
      </p>
    </div>
  );
}
