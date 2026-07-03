"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Trade" },
  { href: "/docs", label: "Docs" },
];

// Top navigation: brand, Trade/Docs links (with the active one highlighted), and a testnet badge.
export default function Navbar() {
  const path = usePathname();
  return (
    <nav className="nav">
      <Link href="/" className="brand">
        <Image className="logo" src="/logo.png" alt="ZKLeverage" width={30} height={30} priority />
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
