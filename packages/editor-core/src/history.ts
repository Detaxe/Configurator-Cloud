import { canonicalJson, type ConfiguratorDocument } from "@configurator/config-schema";

export type History = {
  document: ConfiguratorDocument;
  past: ConfiguratorDocument[];
  future: ConfiguratorDocument[];
};

const LIMIT = 50;

export function createHistory(document: ConfiguratorDocument): History {
  return { document, past: [], future: [] };
}

export function historyCommit(history: History, next: ConfiguratorDocument): History {
  if (canonicalJson(history.document) === canonicalJson(next)) return history;
  return {
    document: next,
    past: [...history.past, history.document].slice(-LIMIT),
    future: [],
  };
}

export function historyUndo(history: History): History {
  const previous = history.past[history.past.length - 1];
  if (!previous) return history;
  return {
    document: previous,
    past: history.past.slice(0, -1),
    future: [history.document, ...history.future].slice(0, LIMIT),
  };
}

export function historyRedo(history: History): History {
  const next = history.future[0];
  if (!next) return history;
  return {
    document: next,
    past: [...history.past, history.document].slice(-LIMIT),
    future: history.future.slice(1),
  };
}
