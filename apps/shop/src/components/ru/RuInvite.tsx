"use client";

import { useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import QRCode from "qrcode";
import { cc4 } from "@coral/api";
import { inviteUrl } from "@/lib/ru/ref";
import { Button, Icon, Sheet } from "@/components/ui";
import styles from "./RuInvite.module.css";
import { L, US } from "@/lib/ru/market";

/**
 * Пригласить в клуб — для вошедшего участника (дистрибьютора). Ссылка ведёт на главную этого магазина и запоминает
 * его как консультанта до регистрации (lib/ru/ref.ts: …/?ref=<Coral ID>); из кабинета — только Coral ID (/account).
 *   «Заполнить анкету» — регистрация нового члена клуба под собой (форма магазина, консультант — вы);
 *   «Ссылка» — как «Поделиться» на странице товара: системное меню «Поделиться» (или скопировать ссылку);
 *   «QR-код» — QR ссылки: показать, поделиться картинкой или сохранить.
 */
export function RuInvite({ memberId, accountWhy = "", onManual }: { memberId: string; accountWhy?: string; onManual: () => void }) {
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [qrOpen, setQrOpen] = useState(false);
  const [qr, setQr] = useState("");

  // ссылка — в этот магазин: регистрация с вами в консультантах (ссылка кабинета coral.club/….html уводит на
  // регистрацию сайта США). Нет Coral ID — ссылка кабинета (/account/ref_link), если он её выдал
  useEffect(() => {
    if (memberId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- адрес сайта известен только в браузере
      setLink(inviteUrl(memberId));
      setError("");
      return;
    }
    let alive = true;
    cc4<{ data?: string | { link?: string; url?: string }; message?: string }>("/account/ref_link").then((r) => {
      if (!alive) return;
      const d = r.json?.data;
      const l = typeof d === "string" ? d : (d?.link ?? d?.url ?? "");
      setLink(l);
      if (!l) {
        const api = r.ok ? L("ссылка пустая", "empty link") : `${L("API ответил", "API answered")} ${r.status || L("нет связи", "no connection")}${r.json?.message ? `: ${r.json.message}` : ""}`;
        setError(
          L(
            `Не удалось получить пригласительную ссылку: ${[accountWhy && `аккаунт — ${accountWhy}`, `ссылка — ${api}`].filter(Boolean).join("; ")}. Попробуйте выйти и войти заново.`,
            `Couldn’t get your invite link: ${[accountWhy && `account — ${accountWhy}`, `link — ${api}`].filter(Boolean).join("; ")}. Try signing out and in again.`,
          ),
        );
      }
    });
    return () => {
      alive = false;
    };
  }, [memberId, accountWhy]);

  useEffect(() => {
    if (!link) return;
    let alive = true;
    QRCode.toDataURL(link, { width: 720, margin: 2, errorCorrectionLevel: "M", color: { dark: "#011130", light: "#ffffff" } })
      .then((url) => alive && setQr(url))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [link]);

  const shareLink = async () => {
    if (!link) return;
    track("share", { content_type: "invite", method: typeof navigator.share === "function" ? "system" : "copy" });
    setNote("");
    if (navigator.share) {
      try {
        await navigator.share({ title: L("Приглашение в Coral Club", "Invitation to Coral Club"), url: link });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setNote(L("Ссылка скопирована", "Link copied"));
    } catch {
      setNote(link);
    }
  };

  const qrFile = async () => {
    const blob = await (await fetch(qr)).blob();
    return new File([blob], "coral-club-priglashenie.png", { type: "image/png" });
  };
  const shareQr = async () => {
    track("share", { content_type: "invite_qr", method: "qr" });
    try {
      const file = await qrFile();
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: L("Приглашение в Coral Club", "Invitation to Coral Club") });
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
    // поделиться файлом нельзя — сохранить картинку
    const a = document.createElement("a");
    a.href = qr;
    a.download = "coral-club-priglashenie.png";
    a.click();
  };

  return (
    <section className={styles.invite} aria-labelledby="ru-invite-h">
      <h2 id="ru-invite-h" className={styles.title}>
        {L("Пригласить в клуб", "Invite to the club")}
      </h2>
      {/* кнопки — UI kit: главная — регистрация вручную, ссылка и QR — второстепенные */}
      {/* США: анкеты через API нет (полная регистрация — на сайте) — только ссылка и QR */}
      {!US && (
        <Button variant="primary" block onClick={onManual}>
          {L("Заполнить анкету", "Fill in the form")}
        </Button>
      )}
      <div className={styles.row}>
        <Button variant="secondary" block onClick={shareLink} disabled={!link}>
          <span className={styles.btnIcon}>
            <Icon name="share" size={20} />
            {L("Ссылка", "Link")}
          </span>
        </Button>
        <Button variant="secondary" block onClick={() => setQrOpen(true)} disabled={!link || !qr}>
          <span className={styles.btnIcon}>
            <Icon name="share" size={20} />
            {L("QR-код", "QR code")}
          </span>
        </Button>
      </div>
      {link === null && <p className={styles.note}>{L("Загружаем вашу ссылку…", "Loading your link…")}</p>}
      {error && <p className={styles.note}>{error}</p>}
      {note && (
        <p className={styles.note} role="status">
          {note}
        </p>
      )}

      <Sheet open={qrOpen} onClose={() => setQrOpen(false)} title={L("QR-код приглашения", "Invite QR code")} closeLabel={L("Закрыть", "Close")}>
        <div className={styles.qrBody}>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR из data: URL, нарисован на странице */}
          {qr && <img className={styles.qr} src={qr} alt={L("QR-код вашей пригласительной ссылки", "QR code of your invite link")} width={280} height={280} />}
          <p className={styles.note}>{L("Наведите камеру телефона — откроется магазин; при регистрации человек попадёт в клуб под вами.", "Point a phone camera at it — the shop opens; when the person joins, they join under you.")}</p>
          <Button variant="primary" block onClick={shareQr}>
            {L("Поделиться QR-кодом", "Share QR code")}
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
