"use client";
import { useEffect, useState } from "react";

export function SaveNotice() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("saved");
    window.history.replaceState(null, "", url);
    const hide = () => setVisible(false);
    document.addEventListener("input", hide);
    document.addEventListener("submit", hide);
    return () => { document.removeEventListener("input", hide); document.removeEventListener("submit", hide); };
  }, []);
  return visible ? <p role="status" className="success">Record saved to the database. Original evidence retained.</p> : null;
}
