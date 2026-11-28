import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [msg, setMsg] = useState("");
  const t = useRef();
  const show = useCallback((m) => { setMsg(m); clearTimeout(t.current); t.current = setTimeout(() => setMsg(""), 2800); }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toast" role="status" hidden={!msg}>{msg}</div>
    </ToastCtx.Provider>
  );
}

export function Modal({ eyebrow, title, onClose, wide, children, footer, onSubmit }) {
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  const inner = (
    <>
      <header>
        <div><div className="eyebrow">{eyebrow}</div><h3>{title}</h3></div>
        <button type="button" className="x" onClick={onClose} aria-label="Close">×</button>
      </header>
      <div className="body">{children}</div>
      {footer && <footer>{footer}</footer>}
    </>
  );
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={"dlg" + (wide ? " wide" : "")} role="dialog" aria-modal="true" aria-label={title}>
        {onSubmit ? <form onSubmit={(e) => { e.preventDefault(); onSubmit(e); }}>{inner}</form> : inner}
      </div>
    </div>
  );
}

// A delete button that asks for a second click instead of a browser dialog.
export function DeleteButton({ onConfirm, label = "Delete", confirmLabel = "Click again to delete", disabled }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return (
    <button type="button" disabled={disabled} className={"btn danger" + (armed ? " armed" : "")}
      onClick={() => (armed ? onConfirm() : setArmed(true))}>{armed ? confirmLabel : label}</button>
  );
}

export const Pill = ({ k, children }) => <span className={"pill " + k}>{children}</span>;
export const Field = ({ label, htmlFor, hint, children, id }) => (
  <div className="field" id={id}>
    {label && (htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span className="lbl">{label}</span>)}
    {children}
    {hint && <span className="hint">{hint}</span>}
  </div>
);

export const ICON = {
  slides: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M12 16v4M8 20h8M7 12l3-3 2 2 4-4" /></svg>,
  video: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M10 9l5 3-5 3z" fill="currentColor" /></svg>,
  article: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 12h7M9 16h7" /></svg>,
  link: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" /></svg>,
  folder: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" /></svg>,
};

export function errText(e, fallback = "Something went wrong. Try again.") {
  const c = e?.code || "";
  if (c.includes("permission-denied")) return "You don't have permission to do that.";
  if (c.includes("unavailable")) return "Can't reach the server. Check your connection.";
  if (c.includes("already-exists") || c.includes("invalid-argument") || c.includes("failed-precondition") || c.includes("not-found")) return e.message || fallback;
  return fallback;
}
