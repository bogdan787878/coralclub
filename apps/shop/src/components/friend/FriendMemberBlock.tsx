"use client";

import { Icon } from "@/components/ui";
import { track } from "@/lib/analytics";
import { registrationUrl } from "@/lib/friend";
import { useFriend } from "./FriendProvider";
import styles from "./FriendMemberBlock.module.css";

/** What membership gives — from the club's own «Быть членом клуба» block. */
const PERKS = [
  "Member prices: significant discounts on Coral Club products",
  "Bonuses and rewards for larger purchases and referrals",
  "Early access to new launches and products",
  "Closed sales: exclusive offers for club members",
  "VIP events: private masterclasses and webinars",
  "Rewards for inviting friends and family",
];

const Check = () => (
  <Icon name="check" size={16} />
);

/**
 * The closing block of the product page: what joining the club gives and a
 * sign-up button. Nothing to choose — registration is optional and the
 * purchase works without it. The sign-up is the shop's own, opened as an
 * invitation from the friend who sent the visitor.
 */
export function FriendMemberBlock({
  title = "Become a club member",
  cta = "Sign up",
  where = "pdp",
  tag = "SAVE 20% ON EVERY ORDER",
  perks = PERKS,
  label = "Club membership",
  className,
}: {
  title?: string;
  /** Button text; `null` — the block without a button (benefits only). */
  cta?: string | null;
  /** Where the block sits — goes to analytics. */
  where?: string;
  tag?: string;
  perks?: readonly string[];
  label?: string;
  className?: string;
} = {}) {
  const { friend } = useFriend();
  const href = friend ? registrationUrl(friend) : undefined;

  return (
    <section
      className={[styles.box, cta === null ? styles.noBtn : "", className ?? ""].filter(Boolean).join(" ")}
      aria-label={label}
      data-analytics-section={`${where}_member_block`}
    >
      <div className={styles.intro}>
        <h2 className={styles.title}>{title}</h2>
        {tag && <span className={styles.tag}>{tag}</span>}
      </div>
      <ul className={styles.perks}>
        {perks.map((t) => (
          <li key={t}>
            <span className={styles.check}>
              <Check />
            </span>
            {t}
          </li>
        ))}
      </ul>
      {cta !== null && (
        <a
          className={styles.btn}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={!href}
          data-analytics-id={`${where}_register_cta`}
          onClick={() => track("friend_register_click", { cta_location: where })}
        >
          {cta}
        </a>
      )}
    </section>
  );
}
