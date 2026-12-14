import type { EvidenceFile } from '@/data/types';

const linkClass = 'inline-flex min-h-11 items-center font-bold text-[var(--lime)] hover:underline';

export function EvidenceDownload({ evidence }: { evidence: EvidenceFile }) {
  // Stored evidence: open the uploaded file (named by its hash, so it is the file that was signed).
  if (evidence.url) {
    return (
      <a href={evidence.url} target="_blank" rel="noreferrer" aria-label={`Open ${evidence.name}`} className={linkClass}>
        Open
      </a>
    );
  }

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
    <button type="button" onClick={download} aria-label={`Download ${evidence.name}`} className={linkClass}>
      Download
    </button>
  );
}
