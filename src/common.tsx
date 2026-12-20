import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "./components/ui/button";
import { landscape } from "./landscape";
import { toast } from "./ui";
export function Dialog({
  title,
  children,
  close,
  submit,
  label,
  action,
  disabled = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  submit: () => void | Promise<void>;
  label: string;
  action: string;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  async function confirm() {
    wait(true);
    fail("");
    try {
      await submit();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="line">
        <h2 id="dialog-title">{title}</h2>
        <Button
          disabled={busy}
          className="plain"
          aria-label="Закрыть"
          onClick={close}
        >
          <X />
        </Button>
      </div>
      <section>{children}</section>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <Button data-act="close" disabled={busy} onClick={close}>
          Отмена
        </Button>
        <Button
          className="primary"
          data-act={action}
          disabled={disabled || busy}
          onClick={confirm}
        >
          {busy ? "Выполняется…" : label}
        </Button>
      </div>
    </dialog>
  );
}
export function Scenery({ theme }: { theme: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => landscape(ref.current!, theme), [theme]);
  return <canvas ref={ref} aria-hidden />;
}
export function Notifications() {
  const [msg, set] = useState("");
  useEffect(() => {
    let timer = 0;
    function show(e: Event) {
      set((e as CustomEvent).detail);
      clearTimeout(timer);
      timer = window.setTimeout(() => set(""), 5100);
    }
    window.addEventListener("optimi-message", show);
    return () => {
      window.removeEventListener("optimi-message", show);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div id="toast" role="status" hidden={!msg}>
      {msg}
    </div>
  );
}
export function useTask() {
  const [busy, set] = useState(false);
  const lock = useRef(false);
  async function run(task: () => Promise<unknown>) {
    if (lock.current) return;
    set(true);
    lock.current = true;
    try {
      await task();
    } catch (e) {
      toast(e);
    } finally {
      lock.current = false;
      set(false);
    }
  }
  return { busy, run };
}
