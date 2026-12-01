"use client";

import { Icon } from "@/components/ui";
import { track } from "@/lib/analytics";
import { registrationUrl } from "@/lib/friend";
import { useFriend } from "./FriendProvider";
import styles from "./PdpSubscribeBox.module.css";

const PERKS = [
  "Early access to new launches and products",
  "VIP events: private masterclasses and webinars",
  "Bonuses and rewards for larger purchases and referrals",
  "Closed sales: exclusive offers for club members",
];

const Check = () => (
  <Icon name="check" size={16} />
);

/**
 * «Subscribe and Save» on the product page: what the club gives and the
 * sign-up (the shop's own, opened as an invitation from the friend). Joining
 * is optional, the purchase works without it.
 */
export function PdpSubscribe({
  title = "Subscribe and Save",
  tag = "−20% on every order",
  perks = PERKS,
  cta = "Become a club member",
  label = "Club membership",
  where = "pdp_subscribe",
}: {
  title?: string;
  tag?: string;
  perks?: readonly string[];
  /** Button text; `null` — benefits only, without the sign-up button. */
  cta?: string | null;
  label?: string;
  /** Where the block sits — goes to analytics. */
  where?: string;
} = {}) {
  const { friend } = useFriend();
  const href = friend ? registrationUrl(friend) : undefined;

  return (
    <section
      className={styles.card}
      aria-label={label}
      data-analytics-section={where}
    >
      <div className={styles.head}>
        <h2 className={styles.title}>{title}</h2>
        {tag && <span className={styles.tag}>{tag}</span>}
      </div>
      <ul className={styles.perks}>
        {perks.map((t) => (
          <li key={t} className={styles.perk}>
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
          data-analytics-id={`${where}_cta`}
          onClick={() =>
            track("friend_register_click", { cta_location: where })
          }
        >
          {cta}
        </a>
      )}
    </section>
  );
}
