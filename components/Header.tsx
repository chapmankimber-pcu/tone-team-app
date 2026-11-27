export default function Header({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="hd">
      <img className="logo" src="/tone-logo.png" alt="Tone Salon" />
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}
