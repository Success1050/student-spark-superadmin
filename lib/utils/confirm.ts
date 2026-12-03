export type DialogVariant = "primary" | "danger" | "warning";

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: DialogVariant;
}

export interface PromptOptions extends ConfirmOptions {
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
}

export type DialogRequest =
  | {
      kind: "confirm";
      id: number;
      options: ConfirmOptions;
      resolve: (value: boolean) => void;
    }
  | {
      kind: "prompt";
      id: number;
      options: PromptOptions;
      resolve: (value: string | null) => void;
    };

type DialogListener = (req: DialogRequest) => void;

let listener: DialogListener | null = null;
const pendingQueue: DialogRequest[] = [];
let nextId = 1;

/**
 * Registers the global modal host listener and flushes any queued dialog requests.
 */
export function subscribeDialogRequests(fn: DialogListener): () => void {
  listener = fn;
  while (pendingQueue.length > 0) {
    const next = pendingQueue.shift();
    if (next) fn(next);
  }
  return () => {
    if (listener === fn) {
      listener = null;
    }
  };
}

/**
 * Opens an in-app confirmation modal and resolves to true when confirmed, false when cancelled.
 */
export function confirmDialog(input: ConfirmOptions | string): Promise<boolean> {
  if (typeof window === "undefined") {
    return Promise.resolve(false);
  }
  const options: ConfirmOptions =
    typeof input === "string" ? { message: input } : input;

  return new Promise<boolean>((resolve) => {
    const req: DialogRequest = {
      kind: "confirm",
      id: nextId++,
      options,
      resolve,
    };
    if (listener) {
      listener(req);
    } else {
      pendingQueue.push(req);
    }
  });
}

/**
 * Opens an in-app prompt modal and resolves to the entered string, or null when cancelled.
 */
export function promptDialog(
  input: PromptOptions | string,
): Promise<string | null> {
  if (typeof window === "undefined") {
    return Promise.resolve(null);
  }
  const options: PromptOptions =
    typeof input === "string" ? { message: input } : input;

  return new Promise<string | null>((resolve) => {
    const req: DialogRequest = {
      kind: "prompt",
      id: nextId++,
      options,
      resolve,
    };
    if (listener) {
      listener(req);
    } else {
      pendingQueue.push(req);
    }
  });
}
