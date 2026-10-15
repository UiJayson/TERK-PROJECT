import { useCallback, useEffect, useState } from "react";
import { fetchConversationsPage } from "../../api/runtime";

/** Threads marked escalated are waiting on the owner. */
export function useWaitingChats(): number {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const page = await fetchConversationsPage({ status: "escalated", limit: 100 });
      setCount(page.items.length);
    } catch {
      setCount(0);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onChange = () => void refresh();
    window.addEventListener("harbor:waiting-chats", onChange);
    return () => window.removeEventListener("harbor:waiting-chats", onChange);
  }, [refresh]);

  return count;
}
