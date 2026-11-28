"use client";

// Opens the Slack app (slack://open). If Slack isn't installed, falls back to the website.
export default function SlackLink() {
  const open = (e: React.MouseEvent) => {
    e.preventDefault();
    const t = setTimeout(() => { if (document.visibilityState === "visible") location.href = "https://tonesalon.slack.com"; }, 1500);
    const cancel = () => { if (document.visibilityState === "hidden") clearTimeout(t); };
    document.addEventListener("visibilitychange", cancel, { once: true });
    location.href = "slack://open";
  };
  return (
    <a className="slack" href="https://tonesalon.slack.com" onClick={open}>
      <span aria-hidden="true">💬</span><span><b>Open Slack</b><small>Team chat, the front desk and trainers</small></span><span aria-hidden="true">›</span>
    </a>
  );
}
