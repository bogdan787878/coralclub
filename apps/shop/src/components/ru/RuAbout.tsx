"use client";

import { useEffect, useRef, useState } from "react";
import { Accent, Button, Container, Heading, Section } from "@/components/ui";
import { Carousel } from "@/components/organisms/Carousel";
import { FriendAdvisors } from "@/components/friend/FriendAdvisors";
import { CertificateLogos } from "@/components/landing/Certificates";
import { asset } from "@/lib/asset";
import { RU_BASE } from "@/lib/ru/shop";
import { nb } from "@/lib/ru/typo";
import { L, US } from "@/lib/ru/market";
import { CommunityReels } from "@/components/organisms/CommunityReels";
import styles from "./RuAbout.module.css";

/** Видео о компании — ролик со страницы coralclub.ru/company/ (39 с), кадр-заставка снят из него же. */
const COMPANY_VIDEO = {
  src: "/video/coral-company.mp4",
  poster: "/video/coral-company-poster.webp",
};

/** Производство — тексты от пользователя (2026-12-11). */
const FACTORIES = L(
  [
    { n: "8", where: "США", what: "производств" },
    { n: "10", where: "Европа", what: "площадок" },
    { n: "6", where: "Азия", what: "производств" },
  ],
  [
    { n: "8", where: "USA", what: "manufacturers" },
    { n: "10", where: "Europe", what: "facilities" },
    { n: "6", where: "Asia", what: "manufacturers" },
  ],
);

/** Лавровая ветвь — вектор от пользователя (Downloads/Vector.svg, 16×35, цвет — токен --color-special). `flip` — правая. */
const LAUREL_D = "M8.0596 0.00346051C8.41684 -0.0293726 8.60851 0.176961 8.8671 0.387887C9.56336 0.955794 10.0964 1.62866 10.5687 2.38395C11.6406 4.12917 11.9735 6.21895 11.4957 8.20338C11.0628 9.97085 10.1484 11.1616 8.58878 12.0968C8.99134 13.0332 9.27908 13.7936 9.32135 14.829C9.37457 16.1319 9.09683 17.0765 8.2429 18.0684C8.33095 18.1697 8.40542 18.2379 8.49717 18.3309C9.98264 19.8351 10.6648 21.763 10.6693 23.8272C13.359 24.4815 14.9363 26.3387 15.7773 28.8595C16.5811 31.269 15.1235 33.2976 12.7793 33.9781C12.221 34.1403 11.2653 34.356 10.7114 34.1521C10.3905 34.0338 10.3088 33.3173 10.4844 33.0624C10.6218 32.8471 11.4288 32.8338 11.7116 32.7531C12.5751 32.5074 13.3523 32.084 13.8212 31.3018C14.3413 30.4342 14.2064 29.6222 13.9611 28.7181C13.8617 28.7891 13.7296 28.8664 13.6241 28.932C11.6983 30.0859 8.97739 30.3246 6.91415 29.4054C5.68022 28.8556 4.6969 27.9275 4.02953 26.7668C3.90228 26.5453 3.39939 25.8238 3.56562 25.5105C4.07332 24.9459 5.12063 24.4339 5.83816 24.2077C2.99158 23.8708 0.815065 21.4641 0.197204 18.8213C0.1366 18.5621 -0.151948 17.6813 0.104575 17.4977C1.03629 16.8305 2.45568 16.5598 3.58899 16.5471C1.14758 15.063 -0.1722 11.9354 0.663663 9.21578C0.812035 8.73305 1.1839 8.79556 1.60927 8.75524C2.82971 8.63955 3.96036 8.85021 5.10574 9.25275C4.28082 7.79013 4.03408 6.25498 4.47094 4.62845C4.8614 3.17459 5.74658 1.88579 6.87369 0.888046C7.20529 0.5945 7.67143 0.222842 8.0596 0.00346051ZM8.84628 22.7472C8.44817 19.9139 6.39703 17.9629 3.42165 18.1638C2.82247 18.2092 2.38128 18.2849 1.80347 18.4708C2.17998 19.927 3.16513 21.3317 4.49232 22.0888C5.4335 22.6257 6.18068 22.7832 7.23786 22.8517C7.81847 22.8575 8.26542 22.8371 8.84628 22.7472ZM7.99108 10.6306L8.02433 10.6531C8.19463 10.5343 8.32776 10.3455 8.46432 10.1857C9.04892 9.50151 9.42235 8.76729 9.66584 7.90215C10.2177 5.94126 9.54552 3.90297 8.28641 2.34981C8.25447 2.31043 8.16287 2.20742 8.12129 2.18508C7.11724 3.02905 6.26004 4.50416 6.16643 5.82141C6.06691 7.22201 6.65817 8.43699 7.34966 9.62626C7.54389 9.96036 7.76072 10.3268 7.99108 10.6306ZM7.33603 16.3C7.5394 15.5409 7.60823 14.9358 7.44366 14.1555C7.05823 12.328 5.58087 11.0291 3.77837 10.5644C3.27413 10.4314 2.75437 10.3639 2.23232 10.3636C1.91336 13.4085 4.41249 15.8391 7.28569 16.4517L7.33603 16.3ZM5.43684 25.9462C6.2291 27.5543 8.09503 28.532 9.87815 28.5226C11.049 28.502 12.1866 28.1361 13.1441 27.4724C12.3327 25.905 10.5131 25.0431 8.76246 25.1384C7.73458 25.1824 6.32947 25.4305 5.43684 25.9462Z";

function Laurel({ flip = false }: { flip?: boolean }) {
  return (
    <svg className={styles.laurel} width="22" height="48" viewBox="0 0 16 35" fill="currentColor" aria-hidden style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <path d={LAUREL_D} />
    </svg>
  );
}

/** Знак под заголовком научного совета — как «Clinicians’ Choice» у Ora, но по смыслу «разработано» (просьба пользователя). */
export function DevelopedBadge({ lines = L<[string, string]>(["Разработано", "учёными"], ["Developed", "by scientists"]) }: { lines?: [string, string] }) {
  return (
    <p className={styles.badge}>
      <Laurel />
      <span className={styles.badgeText}>
        {lines[0]}
        <br />
        {lines[1]}
      </span>
      <Laurel flip />
    </p>
  );
}

/** Отзывы — презентация о компании в Figma (EZcP8gqxDDZwddHm6uBfck, слайды 47–52); фото кадрированы как там. */
const REVIEWS_RU = [
  {
    name: "Фарход Хусанов",
    place: "Ташкент, Узбекистан",
    photo: "khusanov",
    text: "Для меня Coral Club — это не просто инструмент, а образ жизни. Он помогает провести единственную жизнь на этой планете красиво и достойно, а потом — показать путь своим единомышленникам",
  },
  {
    name: "Екатерина Чурина",
    place: "Тюмень, Россия",
    photo: "churina",
    text: "Как взрослый и детский нутрициолог я пришла за качеством, эффективностью и безопасностью продукта. Всё это я тут нашла, но обрела и ещё кое-что — возможность вести бизнес и помогать большому количеству людей одновременно",
  },
  {
    name: "Татьяна Герлах",
    place: "Изумрудный директор",
    photo: "gerlakh",
    text: "Coral Club стал для меня местом осознанной заботы о себе. Я стала активнее и энергичнее, открыла возможность дополнительного бизнеса и нашла сообщество, которое даёт опору, поддержку и уверенность в развитии",
  },
  {
    name: "Лариса Русинс",
    place: "Изумрудный директор",
    photo: "rusins",
    text: "Мне 50 лет, и в Coral Club я воспринимаю возраст не как ограничение, а как точку опоры. Я чувствую больше энергии, внутреннего спокойствия и уверенности в своём теле, а отражение в зеркале радует ухоженностью и живостью",
  },
  {
    name: "Айнур Щербакова",
    place: "Воронеж, Россия",
    photo: "shcherbakova",
    text: "Концепция здоровья в Coral Club превзошла все мои самые смелые ожидания. Я получила совершенно иное качество жизни для своей семьи и обрела привычку бережно заботиться о себе. Ощутить это на собственном опыте — вот оно, счастье!",
  },
  {
    name: "Ильяс Нугуманов",
    place: "Кокшетау, Казахстан",
    photo: "nugumanov",
    text: "Я создал новые привычки у себя и своей семьи, а потом начал рекомендовать продукты своему окружению. Теперь у меня есть свобода строить бизнес без границ, время для семьи, своего здоровья и активного долголетия",
  },
];

/** Отзывы на английском (США) — те же люди и слова, что в презентации о компании. */
const REVIEWS_EN: typeof REVIEWS_RU = [
  {
    name: "Farhod Khusanov",
    place: "Tashkent, Uzbekistan",
    photo: "khusanov",
    text: "For me, Coral Club isn’t just a tool — it’s a way of life. It helps me live the one life I have on this planet beautifully and with dignity, and then show the way to people who share my values",
  },
  {
    name: "Ekaterina Churina",
    place: "Tyumen, Russia",
    photo: "churina",
    text: "As a nutritionist for adults and children, I came for product quality, effectiveness and safety. I found all of that here — and something more: a chance to run a business and help many people at once",
  },
  {
    name: "Tatiana Gerlakh",
    place: "Emerald Director",
    photo: "gerlakh",
    text: "Coral Club became my place of mindful self-care. I’m more active and energetic, I opened up an additional business and found a community that gives me support and confidence to grow",
  },
  {
    name: "Larisa Rusins",
    place: "Emerald Director",
    photo: "rusins",
    text: "I’m 50, and at Coral Club I see age not as a limit but as a foundation. I feel more energy, inner calm and confidence in my body — and I like the well-cared-for, lively face in the mirror",
  },
  {
    name: "Ainur Shcherbakova",
    place: "Voronezh, Russia",
    photo: "shcherbakova",
    text: "Coral Club’s health concept exceeded my boldest expectations. My family got a completely different quality of life, and I built the habit of taking gentle care of myself. Feeling it for yourself — that’s happiness!",
  },
  {
    name: "Ilyas Nugumanov",
    place: "Kokshetau, Kazakhstan",
    photo: "nugumanov",
    text: "I built new habits for myself and my family, then started recommending the products to people around me. Now I have the freedom to build a business without borders — and time for my family, my health and an active long life",
  },
];
const REVIEWS = US ? REVIEWS_EN : REVIEWS_RU;

/** Истории участников (Instagram) — ролики американской главной. */
const REELS = [
  { src: asset("/reels/reel1.mp4"), alt: "Coral Club member sharing her morning hydration routine" },
  { src: asset("/reels/reel2.mp4"), alt: "Member talking about how the Restart program felt" },
  { src: asset("/reels/reel3.mp4"), alt: "Before-and-after story from a long-time member" },
  { src: asset("/reels/reel4.mp4"), alt: "Member showing the products she keeps on her counter" },
  { src: asset("/reels/reel5.mp4"), alt: "Ambassador explaining why she recommends Coral Club" },
];

/** Видео о компании: само запускается без звука, когда блок в экране, и встаёт на паузу, когда ушёл; звук — кнопкой.
 *  Телефон — квадрат на всю ширину экрана, компьютер — 16:9 в контейнере. */
function CompanyVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) void v.play().catch(() => {});
        else v.pause();
      },
      { threshold: 0.5 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);
  const toggleSound = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    if (v.paused) void v.play().catch(() => {});
  };
  return (
    <Section tone="surface" id="about" className={styles.videoSection} data-analytics-section="about_video">
      <Container>
        <Heading as="h2" className={`${styles.h2} ${styles.videoTitle}`}>
          {L("О\u00a0компании", "About the\u00a0company")}
        </Heading>
      </Container>
      <div className={styles.video}>
        <video
          ref={ref}
          className={styles.videoEl}
          src={asset(COMPANY_VIDEO.src)}
          poster={asset(COMPANY_VIDEO.poster)}
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={L("Видео о компании Coral Club", "Video about Coral Club")}
          data-analytics-id="about_video"
        />
        <button
          type="button"
          className={styles.sound}
          onClick={toggleSound}
          aria-label={muted ? L("Включить звук", "Turn sound on") : L("Выключить звук", "Turn sound off")}
          aria-pressed={!muted}
          data-analytics-id="about_video_sound"
        >
          {muted ? <SoundOff /> : <SoundOn />}
        </button>
      </div>
    </Section>
  );
}

// иконки звука (Lucide, ISC) — в @coral/icons их нет
function SoundOff() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z" />
      <path d="m22 9-6 6M16 9l6 6" />
    </svg>
  );
}
function SoundOn() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z" />
      <path d="M16 9a5 5 0 0 1 0 6M19.4 18.4a9 9 0 0 0 0-12.8" />
    </svg>
  );
}

/** Производство и стандарты: тексты от пользователя, знаки сертификатов — как на лендинге Labspace. */
function Production() {
  return (
    <Section tone="default" id="production" data-analytics-section="production">
      <Container className={styles.stack}>
        <div className={styles.head}>
          <Heading as="h2" className={styles.h2}>
            {L("Производство", "Manufacturing")} <Accent>{L("по\u00a0всему миру", "worldwide")}</Accent>
          </Heading>
          <p className={styles.lead}>
            {L(
              nb("Coral Club сотрудничает с производственными площадками по всему миру и сочетает техническую экспертизу, локальный опыт и применимые стандарты качества"),
              "Coral Club works with manufacturing facilities around the world, combining technical expertise, local experience and applicable quality standards",
            )}
          </p>
        </div>
        <ul className={styles.factories}>
          {FACTORIES.map((f) => (
            <li key={f.where} className={styles.factory}>
              <span className={styles.factoryWhere}>{f.where}</span>
              <span className={styles.factoryN}>{f.n}</span>
              <span className={styles.factoryWhat}>{f.what}</span>
            </li>
          ))}
        </ul>
        <div className={styles.standards}>
          <p className={styles.standardsText}>
            {L(
              nb("Продукция производится на предприятиях, которые работают по международно признанным стандартам качества и безопасности и имеют соответствующие сертификаты"),
              "Our products are made at facilities that follow internationally recognized quality and safety standards and hold the corresponding certificates",
            )}
          </p>
          {/* телефон — бегущая строка: два одинаковых ряда подряд, лента едет на ширину одного; веб — сетка (копия скрыта) */}
          <div className={styles.logosMarquee}>
            <div className={styles.logosTrack}>
              <CertificateLogos className={styles.logos} />
              <div className={styles.logosDup} aria-hidden="true">
                <CertificateLogos className={styles.logos} />
              </div>
            </div>
          </div>
        </div>
      </Container>
    </Section>
  );
}

/** Отзывы: карточки как слайды презентации (цитата слева, фото справа); на телефоне — лента вбок. */
function Reviews() {
  return (
    <Section tone="surface" id="reviews" className={styles.reviews} data-analytics-section="reviews">
      <Carousel
        label={L("Отзывы членов клуба", "Member reviews")}
        itemWidth="var(--ru-review-w)"
        maxCols={3}
        title={
          <>
            {L("Отзывы и\u00a0", "Reviews and\u00a0")}
            <Accent>{L("истории", "stories")}</Accent>
          </>
        }
      >
        {REVIEWS.map((r) => (
          <figure key={r.name} className={styles.review}>
            <div className={styles.reviewBody}>
              {/* eslint-disable-next-line @next/next/no-img-element -- статическая сборка без оптимизатора картинок */}
              <img className={styles.quote} src={asset("/media/ru/reviews/quote.svg")} alt="" width={78} height={64} />
              <blockquote className={styles.reviewText}>{US ? r.text : nb(r.text)}</blockquote>
              <figcaption className={styles.reviewWho}>
                <b>— {r.name}</b>
                <span>{r.place}</span>
              </figcaption>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- статическая сборка без оптимизатора картинок */}
            <img className={styles.reviewPhoto} src={asset(`/media/ru/reviews/${r.photo}.webp`)} alt={r.name} width={480} height={1080} loading="lazy" />
          </figure>
        ))}
      </Carousel>
    </Section>
  );
}

/** Финальный экран — текст от пользователя (2026-12-11): скруглённая карточка с градиентом шапки (RuPhoneHeader). */
function Final() {
  return (
    <Section tone="surface" id="join" data-analytics-section="final">
      <Container>
        <div className={styles.final}>
          <Heading as="h2" className={styles.finalTitle}>
            {L("Велнес — путь, который мы проходим", "Wellness is a path we walk")} <Accent>{L("вместе", "together")}</Accent>
          </Heading>
          <p className={styles.finalText}>
            {L(
              nb("Качественные ингредиенты, сообщество, которое поддерживает, и понятная последовательность шагов. Начните с воды — и двигайтесь в своём темпе"),
              "Quality ingredients, a community that supports you and a clear sequence of steps. Start with water — and move at your own pace",
            )}
          </p>
          <Button href={`${RU_BASE}/login/?tab=register`} variant="secondary" className={styles.finalCta} data-analytics-id="final_register">
            {L("Зарегистрироваться", "Join the club")}
          </Button>
        </div>
      </Container>
    </Section>
  );
}

/** Блоки о компании под подборками главной: видео, производство, научный совет, отзывы, финал. */
export function RuAbout() {
  return (
    <>
      <CompanyVideo />
      <Production />
      <FriendAdvisors lang={L<"ru" | "en">("ru", "en")} mobileScroll badge={<DevelopedBadge />} />
      {/* у США отзывов нет (были отзывы из России и СНГ) — вместо них ролики сообщества */}
      {!US && <Reviews />}
      {/* США: истории участников из Instagram — как на американской главной (public/reels) */}
      {US && <CommunityReels title={{ lead: "The proof isn’t on the label.", accent: "It’s in the community." }} body="Real members, real routines. Most people start Coral Club because someone they already trust did first." reels={REELS} />}
      <Final />
    </>
  );
}
