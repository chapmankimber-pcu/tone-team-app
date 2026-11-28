export default function Back({ href = "/more", label = "More" }: { href?: string; label?: string }) {
  return <a href={href} className="note" style={{ display: "inline-block", margin: "0 0 8px" }}>‹ {label}</a>;
}
