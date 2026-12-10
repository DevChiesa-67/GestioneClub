interface PageHeaderProps {
  /** Il titolo è già nell'intestazione del contenuto (ContentHeader). */
  title?: string;
  description?: string;
  actions?: React.ReactNode;
}

/** Descrizione e azioni secondarie sotto l'intestazione della pagina. */
export function PageHeader({ description, actions }: PageHeaderProps) {
  if (!description && !actions) return null;
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      {description && <p className="text-base text-muted">{description}</p>}
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
