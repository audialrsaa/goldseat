
const SELECTED_EVENT_KEY = "goldseat_selected_checkin_event";

export function saveSelectedCheckinEvent(event) {
  if (typeof window === "undefined") return;

  if (!event) {
    localStorage.removeItem(SELECTED_EVENT_KEY);
    return;
  }

  localStorage.setItem(
    SELECTED_EVENT_KEY,
    JSON.stringify(event)
  );
}

export function getSelectedCheckinEvent() {
  if (typeof window === "undefined") return null;

  try {
    const saved = localStorage.getItem(SELECTED_EVENT_KEY);

    return saved ? JSON.parse(saved) : null;
  } catch {
    localStorage.removeItem(SELECTED_EVENT_KEY);
    return null;
  }
}

export function clearSelectedCheckinEvent() {
  if (typeof window === "undefined") return;

  localStorage.removeItem(SELECTED_EVENT_KEY);
}
