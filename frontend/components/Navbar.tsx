"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Trade" },
  { href: "/docs", label: "Docs" },
];

export default function Navbar() {
  const path = usePathname();
  return (
    <nav className="nav">
      <Link href="/" className="brand">
        <span className="mark" aria-hidden />
        <span className="word">OBSCURA</span>
        <span className="tag">/ ZK LEVERAGE</span>
      </Link>
      <div className="navlinks">
        {links.map((l) => {
          const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
          return (
            <Link key={l.href} href={l.href} className={`navlink ${active ? "active" : ""}`}>
              {l.label}
            </Link>
          );
        })}
        <span className="navbadge">TESTNET</span>
      </div>
    </nav>
  );
}
