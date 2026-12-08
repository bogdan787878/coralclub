/**
 * Документы товара на странице товара: вместо имени файла из API («Пентокаг.pdf», «RU.pdf») — что это за документ и
 * что он подтверждает. Тип определяем по имени файла; файлы с невнятными именами проверены вручную (8 декабря 2026)
 * и записаны в BY_LINK. Документы с истёкшим сроком («до 22.09.2026» в имени) не показываем.
 */

export type DocKind = "sgr" | "declaration" | "conformity" | "halal" | "kosher" | "other";
export type RuDoc = { kind: DocKind; title: string; text: string; until?: string; link: string };

const TITLE: Record<DocKind, string> = {
  sgr: "Свидетельство о государственной регистрации",
  declaration: "Декларация о соответствии ЕАЭС",
  conformity: "Сертификат соответствия",
  halal: "Сертификат «Халяль»",
  kosher: "Сертификат «Кошер»",
  other: "Документ на продукт",
};

const TEXT: Record<DocKind, string> = {
  sgr: "Продукт прошёл государственную регистрацию как биологически активная добавка, внесён в реестр ЕАЭС и разрешён к продаже. Безопасность подтверждена экспертизой Роспотребнадзора.",
  declaration: "Продукт соответствует требованиям безопасности технического регламента ЕАЭС. Основание — испытания в аккредитованной лаборатории.",
  conformity: "Аккредитованный орган по сертификации проверил продукт и подтвердил, что он соответствует требованиям технических регламентов ЕАЭС.",
  halal: "Состав и производство продукта соответствуют нормам халяль.",
  kosher: "Продукт соответствует требованиям кашрута.",
  other: "",
};

/** Файлы, у которых по имени тип не понять: открыты и проверены вручную (ключ — путь после /upload/iblock/). */
const BY_LINK: Record<string, DocKind> = {
  "ea5/hc6if0evqztn7um6e9bnh3zrimh2iua5.pdf": "sgr", // «Сертификат на Коло-ваду» — СГР «Программа 2 Коло-Вада Плюс»
  "317/cxsq45msj64exlhow4gex58pn8wqpsku.pdf": "sgr", // «RU.pdf» — Дейли Делишес Хай-Файбер
  "5f2/lgrk0tad8tj8ts3pxp37s5vf1ze93ero.pdf": "sgr", // «Пентокаг.pdf» — ПентоКан
  "084/zepq84a01risw1ado903h6nbjbshhbhr.pdf": "kosher", // Orthodox Union, Nutrilo (ПентоКан)
  "4f8/goidnhlbgqaw1ov6q5etns2p5w0gc3c0.pdf": "sgr", // «rMMMMu.pdf» — Метастик
  "0e0/pkral40xm573ve7rof6ehz8fbgk7l5w3.pdf": "sgr", // «ULT_RU.pdf» — Алтимейт Макс
  "03d/semnxo6vbwih7hlsv78of8khd39p8xy1.pdf": "sgr", // «RU_L.pdf» — Корал Лецитин
  "e85/1y2zwmujp5nsrgvoutsv98vrfldpio7e.pdf": "sgr", // «84dq….pdf» — Ассимилятор
  "05b/05bb002d5ac0e4811c8c0b2970a5d47b.pdf": "sgr", // «на сайт.pdf» — Промарин пептиды коллагена
  "c2b/rwmjc49d2amddsvdfh3o6mtfk3cnbp3d.pdf": "declaration", // зубная паста Coralbrite
  "ee4/uzedayoxcheprzyiayl7ug2005id36ts.pdf": "declaration", // жир эму с маслом чайного дерева
  "000/yf3vbpfdcn723y13fza85s3te78sm3yw.pdf": "declaration", // Сильвер гель
  "0fa/yd1vhg8cvcn90g0cs8s2v700y3otx2jn.pdf": "declaration", // Cool Relief
};

function kindOf(label: string, key: string): DocKind {
  if (BY_LINK[key]) return BY_LINK[key];
  if (/halal/i.test(label)) return "halal";
  if (/kosher|кошер/i.test(label)) return "kosher";
  if (/рег\.?\s*св-во|свидетельство|СГР/i.test(label)) return "sgr";
  if (/сертификат соответствия/i.test(label)) return "conformity";
  // «ДС по ТР ТС_…», «…_ДС_ЕАЭС N RU Д-KR.…», «ЕАЭС N RU Д-NL.…» (в ЕАЭС бывают латинские E/A/C — смотрим на «Д-XX.»)
  if (/(^|[\s_])ДС[\s_]|декларац|Д-[A-Z]{2}[.\s]/i.test(label)) return "declaration";
  // «Daily Delicious Beauty Shake (2115, …)_RU.pdf», «B-Kurunga (2154, 2156)_RU.pdf» — проверенные свидетельства о
  // регистрации: так выгружает их сайт (название на латинице, артикулы, _RU)
  if (/\(\d{4,}(,\s*\d{4,})*\)_RU\.pdf$/i.test(label)) return "sgr";
  return "other";
}

/** Последняя дата в имени файла («до 27.04.2030», «_02 01 2025_01 01 2027», «до 02.02.31») → «27.04.2030». */
function untilOf(label: string): string | undefined {
  const all = [...label.matchAll(/(\d{2})[ .](\d{2})[ .](\d{4}|\d{2})\b/g)];
  const m = all[all.length - 1];
  return m ? `${m[1]}.${m[2]}.${m[3].length === 2 ? `20${m[3]}` : m[3]}` : undefined;
}

const expired = (until: string, now: Date) => {
  const [d, m, y] = until.split(".").map(Number);
  return new Date(y, m - 1, d, 23, 59, 59) < now;
};

/** Документы для страницы товара: тип, пояснение, срок; без повторов и без истёкших. */
export function ruDocs(certs: { label: string; link: string }[], now = new Date()): RuDoc[] {
  const seen = new Set<string>();
  const out: RuDoc[] = [];
  for (const c of certs) {
    if (seen.has(c.link)) continue;
    seen.add(c.link);
    const key = c.link.split("/upload/iblock/")[1] ?? c.link;
    const kind = kindOf(c.label, key);
    // у свидетельств о регистрации срок не ограничен — дата в имени («_до …») бывает только у деклараций и сертификатов
    const until = kind === "sgr" ? undefined : untilOf(c.label);
    if (until && expired(until, now)) continue;
    out.push({ kind, title: TITLE[kind], text: TEXT[kind], until, link: c.link });
  }
  // одинаковые по смыслу документы рядом: сначала регистрация и декларации, потом халяль и кошер
  const order: DocKind[] = ["sgr", "declaration", "conformity", "halal", "kosher", "other"];
  return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
