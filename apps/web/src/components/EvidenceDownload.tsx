import type { EvidenceFile } from '@/data/types';

export function EvidenceDownload({ evidence }: { evidence: EvidenceFile }) {
  if (!evidence.file) {
    return <span className="text-[13px] text-[var(--muted)]">Sample record</span>;
  }

  const file = evidence.file;

  function download() {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <button
      type="button"
      onClick={download}
      aria-label={`Download ${evidence.name}`}
      className="inline-flex min-h-11 items-center font-bold text-[var(--lime)] hover:underline"
    >
      Download
    </button>
  );
}
