export default function Stat({ label, value, hint, icon }) {
  return (
    <div className="stat">
      <div className="stat__label">
        {icon}
        {label}
      </div>
      <div className="stat__value num">{value}</div>
      {hint && <div className="stat__hint">{hint}</div>}
    </div>
  );
}
