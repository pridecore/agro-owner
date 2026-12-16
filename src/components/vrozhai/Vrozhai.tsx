"use client";

// Демо «Врожай»: кабінет власника агрогосподарства, 9 полів, 1 240 га, сезон 2026.
// Огляд прибутку з гектара по полях (2025, 2026, план 2027), картка поля з витратами за операціями
// і сценарієм «що якщо», склад зерна з продажами, журнал витрат, план культур на 2027 і чутливість до цін.
// Усе рахується з даних: прибуток / га = врожайність × ціна - витрати на га; собівартість т = витрати на га / врожайність.
// Бекенду немає: продажі, ціни партій, нові витрати й план зберігаються в localStorage.
import { useEffect, useState } from "react";
import Image from "next/image";
import { Link } from "@/i18n/navigation";

const C4 = [0, 1, 2, 3]; // культури: пшениця, соняшник, кукурудза, ріпак
const PHOTO = ["wheat", "sunflower", "corn", "aerial"]; // для ріпаку окремого фото немає, беремо аерознімок поля
const CAT_COL = ["#16181d", "#b45309", "#a8a29e", "#d6d3d1"];
// Операції: категорія (0 оренда, 1 насіння/добрива/ЗЗР, 2 техніка й пальне, 3 люди та інше) і дата проведення у 2026
const OP_CAT = [0, 1, 1, 1, 2, 2, 2, 3];
const OP_DATE = ["15.01", "02.04", "20.03", "18.05", "28.03", "", "30.09", "31.10"];
const HARVEST_DATE = ["24.07", "22.09", "18.10", "12.07"];
// Витрати на гектар за операціями для кожної культури, $ (сезон 2026)
const OPS = [
  [110, 70, 190, 85, 65, 55, 40, 45], // пшениця, разом 660
  [110, 120, 110, 95, 60, 50, 35, 40], // соняшник, 620
  [110, 160, 230, 80, 70, 75, 95, 50], // кукурудза, 870
  [110, 85, 200, 110, 65, 55, 40, 45], // ріпак, 710
];
const PRICE25 = [196, 415, 162, 410]; // середні ціни продажу 2025, $/т
const COST25 = 0.94; // витрати 2025 відносно 2026
// Довідник на 2027: врожайність т/га, ціна $/т, витрати $/га
const REF = [
  { y: 5.9, p: 215, c: 680 },
  { y: 2.9, p: 450, c: 635 },
  { y: 8.6, p: 175, c: 890 },
  { y: 3.1, p: 430, c: 725 },
];
const ROT = 0.8; // соняшник по соняшнику: мінус 20% врожайності
// Поля: площа, [культура, врожайність т/га] за 2024, 2025, 2026, коефіцієнт витрат (оренда, логістика), якість ґрунту для прогнозу
type Field = { ha: number; hist: [number, number][]; k: number; q: number };
const FIELDS: Field[] = [
  { ha: 142, hist: [[0, 5.6], [1, 2.8], [0, 6.4]], k: 1, q: 1.05 },
  { ha: 118, hist: [[2, 7.8], [0, 5.9], [1, 3.0]], k: 0.97, q: 1 },
  { ha: 186, hist: [[1, 2.7], [2, 7.4], [0, 2.9]], k: 1.02, q: 0.85 },
  { ha: 96, hist: [[2, 7.2], [0, 6.1], [3, 3.2]], k: 1, q: 1 },
  { ha: 220, hist: [[0, 5.4], [2, 8.1], [1, 3.1]], k: 0.95, q: 1.02 },
  { ha: 134, hist: [[0, 5.8], [1, 2.9], [2, 8.6]], k: 1.03, q: 0.98 },
  { ha: 164, hist: [[3, 2.9], [0, 6.0], [2, 9.2]], k: 1, q: 1.06 },
  { ha: 88, hist: [[2, 7.0], [1, 2.6], [1, 2.4]], k: 0.98, q: 0.9 },
  { ha: 92, hist: [[1, 2.5], [3, 3.0], [0, 5.8]], k: 1.01, q: 0.97 },
];
const TOTAL_HA = FIELDS.reduce((a, f) => a + f.ha, 0);
const crop26 = (i: number) => FIELDS[i].hist[2][0];
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const dateKey = (d: string) => Number(d.slice(3, 5)) * 100 + Number(d.slice(0, 2));

// Журнал витрат 2026: операції за нормами культури на кожному полі плюс позапланові роботи
type Exp = { f: number; op: number; sum: number; date: string };
const BASE_LOG: Exp[] = [
  ...FIELDS.flatMap((f, i) => OPS[crop26(i)].map((v, op) => ({ f: i, op, sum: Math.round(v * f.k * f.ha), date: op === 5 ? HARVEST_DATE[crop26(i)] : OP_DATE[op] }))),
  { f: 2, op: 3, sum: 7070, date: "09.06" }, // повторне обприскування проти хвороби
  { f: 6, op: 6, sum: 5400, date: "12.10" }, // додаткове сушіння вологої кукурудзи
  { f: 7, op: 3, sum: 2600, date: "02.06" },
].sort((a, b) => dateKey(b.date) - dateKey(a.date));

// Зібрано у 2026 за культурами, т
const HARVEST = C4.map((c) => Math.round(FIELDS.reduce((a, f) => (f.hist[2][0] === c ? a + f.ha * f.hist[2][1] : a), 0)));
// Партії на складі: [культура, клас]
const LOT_META: [number, number][] = [[0, 0], [0, 1], [1, 2], [2, 1], [3, 2]];
// Продажі до сьогодні: [партія, т, ціна, покупець, дата]
const SALES0: [number, number, number, number, string][] = [[3, 600, 172, 2, "05.11"], [2, 500, 440, 1, "14.10"], [0, 900, 209, 0, "08.08"], [4, 200, 425, 1, "20.07"]];
const rest = (c: number) => HARVEST[c] - SALES0.reduce((a, x) => (LOT_META[x[0]][0] === c ? a + x[1] : a), 0);
const W2 = Math.round(rest(0) * 0.7);
const LOTS0 = [W2, rest(0) - W2, rest(1), rest(2), rest(3)].map((t, i) => ({ t, price: [218, 205, 455, 176, 432][i] }));
const PLAN0 = [2, 0, 1, 0, 0, 1, 1, 0, 3];

type Row = { i: number; crop: number; prev: number; y: number; price: number; cats: number[]; cost: number; profit: number };
const byCat = (ops: number[]) => [0, 1, 2, 3].map((c) => ops.reduce((a, v, o) => (OP_CAT[o] === c ? a + v : a), 0));
const mk = (i: number, crop: number, prev: number, y: number, price: number, ops: number[]): Row => {
  const cats = byCat(ops);
  const cost = sum(cats);
  return { i, crop, prev, y, price, cats, cost, profit: y * price - cost };
};
const ROWS25 = FIELDS.map((f, i) => mk(i, f.hist[1][0], f.hist[0][0], f.hist[1][1], PRICE25[f.hist[1][0]], OPS[f.hist[1][0]].map((v) => v * f.k * COST25)));
const planRow = (i: number, crop: number, price: number) => {
  const f = FIELDS[i];
  const rot = crop === 1 && crop26(i) === 1;
  return mk(i, crop, crop26(i), REF[crop].y * f.q * (rot ? ROT : 1), price, OPS[crop].map((v) => (v * REF[crop].c * f.k) / sum(OPS[crop])));
};
const total = (rows: Row[]) =>
  rows.reduce((a, r) => {
    const ha = FIELDS[r.i].ha;
    return { revenue: a.revenue + r.y * r.price * ha, cost: a.cost + r.cost * ha, profit: a.profit + r.profit * ha };
  }, { revenue: 0, cost: 0, profit: 0 });

const T = {
  uk: {
    brand: "Врожай",
    demoBar: "Демо-платформа · Приклад",
    site: "Сайт розробника",
    nav: ["Огляд", "Поля", "Склад і продажі", "Витрати", "План 2027", "Ціни"],
    seasons: ["2025", "2026", "План 2027"],
    crops: ["Пшениця", "Соняшник", "Кукурудза", "Ріпак"],
    cats: ["Оренда землі", "Насіння, добрива, ЗЗР", "Техніка й пальне", "Люди та інше"],
    ops: ["Оренда землі", "Насіння", "Добрива", "Засоби захисту рослин", "Обробіток ґрунту й сівба", "Збирання", "Пальне, транспорт, сушіння", "Зарплата та інше"],
    field: (n: number) => `Поле ${n}`,
    ha: "га",
    tha: "т/га",
    title: ["Скільки заробило кожне поле", "Скільки заробило кожне поле", "Скільки може заробити кожне поле"],
    sub: (y: string, ha: string) => `Сезон ${y} · 9 полів · ${ha} га · дані з обліку робіт, складу й продажів`,
    subPlan: (ha: string) => `План 2027 · 9 полів · ${ha} га · прогноз за довідником культур`,
    kpi: ["Виручка", "Собівартість", "Прибуток на гектар", "Зерно на складі", "Прибуток"],
    kpiRev26: (sold: string, stock: string) => `продано на ${sold}, на складі зерна на ${stock}`,
    kpiStock: (v: string) => `за поточними цінами ${v}`,
    forecast: "прогноз",
    tableTitle: "Поля за прибутком на гектар",
    cols: ["Поле", "Врожайність", "Витрати на га", "Собівартість т", "Прибуток / га"],
    catTitle: "Структура витрат",
    stTitle: "Зерно на складі",
    todo: "Що зробити",
    tipLoss: (f: string, y: string, c: string, p: string, be: string) => `${f} у мінусі: врожайність ${y} т/га, собівартість ${c}/т, а ціна ${p}/т. Беззбиткова врожайність для цього поля ${be} т/га.`,
    tipRot: (f: string) => `${f}: соняшник другий рік поспіль. Це виснажує ґрунт і накопичує хвороби.`,
    tipRotY: (y: string, avg: string) => ` Врожайність ${y} т/га проти ${avg} т/га на інших полях із соняшником.`,
    tipRotPlan: " У прогнозі врожайність нижча на 20%.",
    tipBest: (f: string, c: string, p: string) => `Найвищий прибуток на гектар: ${f}, ${c}, ${p}.`,
    tipNoLoss: "Збиткових полів немає.",
    toPlan: "До плану 2027",
    toStock: "Склад і продажі",
    fieldsTitle: "Поля сезону 2026",
    fieldsSub: "Відкрийте поле, щоб побачити витрати за операціями й порахувати сценарій.",
    card: "Картка поля",
    season26: "Сезон 2026",
    fKpi: ["Врожайність", "Ціна", "Собівартість т", "Прибуток / га", "Прибуток з поля"],
    byCat: "Витрати за категоріями",
    byOp: "Витрати за операціями",
    perHa: "на га",
    costTotal: "Разом витрати",
    yieldHist: "Врожайність по роках",
    whatIf: "Що якщо",
    whatIfSub: "Змініть врожайність або ціну, прибуток перерахується.",
    wYield: "Врожайність, т/га",
    wPrice: "Ціна, $/т",
    wRes: ["Прибуток / га", "З поля", "Різниця з фактом"],
    breakEven: (y: string, p: string) => `Беззбитковість: ${y} т/га при цій ціні або ${p}/т при цій врожайності.`,
    wReset: "Повернути факт",
    plan27: (c: string) => `У плані 2027: ${c}`,
    close: "Закрити",
    stSub: "Ціну партії можна змінити: вартість складу й прибуток полів перерахуються.",
    stCols: ["Зерно", "Тонн", "Ціна, $/т", "Вартість"],
    cls: ["2 клас", "3 клас", "базисна якість"],
    stKpi: ["Продано", "На складі", "Вартість складу"],
    soldOut: "продано повністю",
    priceOf: (l: string) => `Ціна партії ${l}, $/т`,
    sell: "Продати зерно",
    lot: "Партія",
    tons: "Тонн",
    price: "Ціна, $/т",
    buyer: "Покупець",
    sellBtn: "Продати",
    tooMuch: (v: string) => `У партії лише ${v}`,
    sold: (tn: string, v: string) => `Продано ${tn} на суму ${v}, склад і виручку перераховано.`,
    salesTitle: "Продажі",
    salesCols: ["Дата", "Зерно", "Тонн", "Ціна", "Сума", "Покупець"],
    buyers: ["Агротрейд Південь", "Олійний завод «Степ Демо»", "Комбікормовий завод «Нива Демо»", "Портовий термінал «Дунай Демо»"],
    expTitle: "Журнал витрат",
    expSub: "Кожна витрата привʼязана до поля й операції і входить у собівартість поля.",
    allFields: "Усі поля",
    allCats: "Усі категорії",
    expCols: ["Дата", "Поле", "Операція", "Категорія", "Сума"],
    expTotal: (n: number, v: string) => `${n} записів · разом ${v}`,
    more: "Показати ще",
    add: "Додати витрату",
    fieldL: "Поле",
    opL: "Операція",
    sumL: "Сума, $",
    addBtn: "Додати",
    added: (v: string, f: string) => `Додано ${v}, ${f}. Собівартість поля перераховано.`,
    today: "сьогодні",
    pTitle: "План сезону 2027",
    pSub: "Оберіть культуру для кожного поля. Врожайність, ціна й витрати беруться з довідника з поправкою на ґрунт поля.",
    pKpi: ["Прогноз виручки", "Витрати", "Прибуток", "Різниця з 2026"],
    crop27: "Культура на 2027",
    was26: "у 2026",
    rotWarn: "Соняшник другий рік поспіль: прогноз врожайності знижено на 20%.",
    refTitle: "Довідник культур на 2027",
    refCols: ["Культура", "Врожайність", "Ціна", "Витрати на га", "Прибуток / га"],
    pReset: "Скинути план",
    prTitle: "Ціни на зерно",
    prSub: "Посуньте ціну культури й подивіться, як зміниться прибуток. Продане зерно вже має ціну, тому на 2026 впливає лише те, що лежить на складі. План 2027 рахується від ціни довідника.",
    prStock: (v: string) => `на складі ${v}`,
    prBe: (v: string) => `беззбиткова ціна 2026: ${v}/т`,
    prRes: ["Прибуток 2026", "Прибуток плану 2027"],
    prCols: ["Поле", "Прибуток / га 2026", "За новими цінами"],
    prReset: "Повернути поточні ціни",
    demo: "Демо-проєкт. Дані вигадані, зміни зберігаються лише у вашому браузері.",
    reset: "Скинути демо",
  },
  en: {
    brand: "Vrozhai",
    demoBar: "Demo platform · Example",
    site: "Developer's site",
    nav: ["Overview", "Fields", "Storage & sales", "Expenses", "Plan 2027", "Prices"],
    seasons: ["2025", "2026", "Plan 2027"],
    crops: ["Wheat", "Sunflower", "Corn", "Rapeseed"],
    cats: ["Land rent", "Seeds, fertiliser, crop protection", "Machinery and fuel", "People and other"],
    ops: ["Land rent", "Seeds", "Fertiliser", "Crop protection", "Tillage and sowing", "Harvesting", "Fuel, transport, drying", "Wages and other"],
    field: (n: number) => `Field ${n}`,
    ha: "ha",
    tha: "t/ha",
    title: ["What each field earned", "What each field earned", "What each field can earn"],
    sub: (y: string, ha: string) => `Season ${y} · 9 fields · ${ha} ha · data from field work, storage and sales records`,
    subPlan: (ha: string) => `Plan 2027 · 9 fields · ${ha} ha · forecast from the crop reference table`,
    kpi: ["Revenue", "Costs", "Profit per hectare", "Grain in storage", "Profit"],
    kpiRev26: (sold: string, stock: string) => `${sold} sold, ${stock} of grain in storage`,
    kpiStock: (v: string) => `worth ${v} at current prices`,
    forecast: "forecast",
    tableTitle: "Fields by profit per hectare",
    cols: ["Field", "Yield", "Cost per ha", "Cost per t", "Profit / ha"],
    catTitle: "Cost structure",
    stTitle: "Grain in storage",
    todo: "What to do",
    tipLoss: (f: string, y: string, c: string, p: string, be: string) => `${f} is loss-making: yield ${y} t/ha, cost ${c}/t, price ${p}/t. Break-even yield for this field is ${be} t/ha.`,
    tipRot: (f: string) => `${f}: sunflower for the second year in a row. It depletes the soil and builds up disease.`,
    tipRotY: (y: string, avg: string) => ` Yield ${y} t/ha against ${avg} t/ha on other sunflower fields.`,
    tipRotPlan: " The forecast yield is 20% lower.",
    tipBest: (f: string, c: string, p: string) => `Highest profit per hectare: ${f}, ${c}, ${p}.`,
    tipNoLoss: "No loss-making fields.",
    toPlan: "Go to plan 2027",
    toStock: "Storage & sales",
    fieldsTitle: "Fields, season 2026",
    fieldsSub: "Open a field to see costs by operation and run a scenario.",
    card: "Field card",
    season26: "Season 2026",
    fKpi: ["Yield", "Price", "Cost per t", "Profit / ha", "Field profit"],
    byCat: "Costs by category",
    byOp: "Costs by operation",
    perHa: "per ha",
    costTotal: "Total costs",
    yieldHist: "Yield by year",
    whatIf: "What if",
    whatIfSub: "Change the yield or price and profit recalculates.",
    wYield: "Yield, t/ha",
    wPrice: "Price, $/t",
    wRes: ["Profit / ha", "Field total", "Difference from actual"],
    breakEven: (y: string, p: string) => `Break-even: ${y} t/ha at this price or ${p}/t at this yield.`,
    wReset: "Back to actual",
    plan27: (c: string) => `In plan 2027: ${c}`,
    close: "Close",
    stSub: "You can change a lot's price: storage value and field profit recalculate.",
    stCols: ["Grain", "Tonnes", "Price, $/t", "Value"],
    cls: ["Class 2", "Class 3", "Base quality"],
    stKpi: ["Sold", "In storage", "Storage value"],
    soldOut: "sold out",
    priceOf: (l: string) => `Price of lot ${l}, $/t`,
    sell: "Sell grain",
    lot: "Lot",
    tons: "Tonnes",
    price: "Price, $/t",
    buyer: "Buyer",
    sellBtn: "Sell",
    tooMuch: (v: string) => `The lot only has ${v}`,
    sold: (tn: string, v: string) => `Sold ${tn} for ${v}; storage and revenue recalculated.`,
    salesTitle: "Sales",
    salesCols: ["Date", "Grain", "Tonnes", "Price", "Amount", "Buyer"],
    buyers: ["Agrotrade South", "Step Demo oil plant", "Nyva Demo feed mill", "Danube Demo port terminal"],
    expTitle: "Expense log",
    expSub: "Every expense is tied to a field and an operation and goes into that field's costs.",
    allFields: "All fields",
    allCats: "All categories",
    expCols: ["Date", "Field", "Operation", "Category", "Amount"],
    expTotal: (n: number, v: string) => `${n} entries · total ${v}`,
    more: "Show more",
    add: "Add an expense",
    fieldL: "Field",
    opL: "Operation",
    sumL: "Amount, $",
    addBtn: "Add",
    added: (v: string, f: string) => `Added ${v}, ${f}. Field costs recalculated.`,
    today: "today",
    pTitle: "Season plan 2027",
    pSub: "Choose a crop for each field. Yield, price and costs come from the reference table, adjusted for the field's soil.",
    pKpi: ["Forecast revenue", "Costs", "Profit", "Difference from 2026"],
    crop27: "Crop for 2027",
    was26: "in 2026",
    rotWarn: "Sunflower for the second year in a row: forecast yield reduced by 20%.",
    refTitle: "Crop reference table for 2027",
    refCols: ["Crop", "Yield", "Price", "Cost per ha", "Profit / ha"],
    pReset: "Reset plan",
    prTitle: "Grain prices",
    prSub: "Move a crop's price and see how profit changes. Grain already sold has its price, so for 2026 only what is in storage is affected. Plan 2027 is based on the reference price.",
    prStock: (v: string) => `${v} in storage`,
    prBe: (v: string) => `2026 break-even price: ${v}/t`,
    prRes: ["Profit 2026", "Plan 2027 profit"],
    prCols: ["Field", "Profit / ha 2026", "At new prices"],
    prReset: "Back to current prices",
    demo: "Demo project. Data is made up; changes stay in your browser only.",
    reset: "Reset demo",
  },
};

type Sale = { lot: number; t: number; price: number; buyer: string; date: string };
type Saved = { lots: { t: number; price: number }[]; sales: Sale[]; exp: Exp[]; plan: number[] };
const makeEmpty = (lang: "uk" | "en"): Saved => ({
  lots: LOTS0,
  sales: SALES0.map(([lot, t, price, b, date]) => ({ lot, t, price, buyer: T[lang].buyers[b], date })),
  exp: [],
  plan: PLAN0,
});
const ONE = [1, 1, 1, 1];
const SELL0 = { lot: 3, t: "", price: String(LOTS0[3].price), buyer: "" };
const EXP0 = { f: 0, op: 3, sum: "" };
const grp = (n: number, sep: string) => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, sep);

export function Vrozhai({ locale }: { locale: string }) {
  const lang = locale === "en" ? "en" : "uk";
  const t = T[lang];
  const uk = lang === "uk";
  const key = `vrozhai:${lang}:v1`;
  const [s, setS] = useState<Saved>(() => makeEmpty(lang));
  const [nav, setNav] = useState(0);
  const [season, setSeason] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const [wy, setWy] = useState(0);
  const [wp, setWp] = useState(0);
  const [sf, setSf] = useState(SELL0);
  const [sellMsg, setSellMsg] = useState("");
  const [ef, setEf] = useState(EXP0);
  const [expMsg, setExpMsg] = useState("");
  const [fField, setFField] = useState(-1);
  const [fCat, setFCat] = useState(-1);
  const [limit, setLimit] = useState(20);
  const [px, setPx] = useState(ONE.map(() => 0)); // зміна ціни культури, %

  useEffect(() => {
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const v = JSON.parse(raw);
        const ok =
          Array.isArray(v?.lots) && v.lots.length === LOT_META.length && v.lots.every((l: { t: unknown; price: unknown }) => typeof l?.t === "number" && typeof l?.price === "number") &&
          Array.isArray(v?.sales) && Array.isArray(v?.exp) && v.exp.every((e: Exp) => FIELDS[e?.f] && OP_CAT[e?.op] !== undefined && typeof e?.sum === "number") &&
          Array.isArray(v?.plan) && v.plan.length === FIELDS.length && v.plan.every((c: number) => REF[c]);
        if (!ok) throw 0;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- одноразове читання localStorage після монтування
        setS(v);
      } catch {
        localStorage.removeItem(key);
      }
    }
  }, [key]);
  const save = (next: Saved) => {
    setS(next);
    localStorage.setItem(key, JSON.stringify(next));
  };

  // Формати: "$1,12 млн", "$684 тис.", "6,4 т/га"
  const sep = uk ? " " : ",";
  const neg = (n: number) => (Math.round(n) < 0 ? "−" : "");
  const usd = (n: number) => `${neg(n)}$${grp(n, sep)}`;
  const money = (n: number) => {
    const a = Math.abs(n);
    if (a >= 1e6) return `${neg(n)}$${uk ? `${(a / 1e6).toFixed(2).replace(".", ",")} млн` : `${(a / 1e6).toFixed(2)}M`}`;
    if (a >= 1e4) return `${neg(n)}$${Math.round(a / 1e3)}${uk ? " тис." : "K"}`;
    return usd(n);
  };
  const signed = (n: number) => `${Math.round(n) > 0 ? "+" : ""}${money(n)}`;
  const dec = (n: number, d = 1) => (uk ? n.toFixed(d).replace(".", ",") : n.toFixed(d));
  const tons = (n: number) => `${grp(n, sep)} ${uk ? "т" : "t"}`;
  const lc = (c: number) => t.crops[c].toLowerCase();

  // Дані 2026: витрати полів з журналу, ціна культури = (продане + склад за поточною ціною) / зібране
  const log = [...s.exp, ...BASE_LOG];
  const lotCrop = (i: number) => LOT_META[i][0];
  const soldV = C4.map((c) => s.sales.reduce((a, x) => (lotCrop(x.lot) === c ? a + x.t * x.price : a), 0));
  const stT = C4.map((c) => s.lots.reduce((a, l, i) => (lotCrop(i) === c ? a + l.t : a), 0));
  const stV = C4.map((c) => s.lots.reduce((a, l, i) => (lotCrop(i) === c ? a + l.t * l.price : a), 0));
  const price26 = (k: number[]) => C4.map((c) => (HARVEST[c] ? (soldV[c] + stV[c] * k[c]) / HARVEST[c] : REF[c].p));
  const opsHa = FIELDS.map((f, i) => OP_CAT.map((_, o) => log.reduce((a, e) => (e.f === i && e.op === o ? a + e.sum : a), 0) / f.ha));
  const rows26 = (pr: number[]) => FIELDS.map((f, i) => mk(i, crop26(i), f.hist[1][0], f.hist[2][1], pr[crop26(i)], opsHa[i]));
  const rowsPlan = (k: number[]) => FIELDS.map((_, i) => planRow(i, s.plan[i], REF[s.plan[i]].p * k[s.plan[i]]));
  const r26 = rows26(price26(ONE));
  const rPlan = rowsPlan(ONE);
  const tot26 = total(r26);
  const totPlan = total(rPlan);

  // Огляд
  const rows = [ROWS25, r26, rPlan][season];
  const tot = total(rows);
  const sorted = [...rows].sort((a, b) => b.profit - a.profit);
  const maxCost = Math.max(...rows.map((r) => r.cost));
  const losses = sorted.filter((r) => r.profit < 0);
  const rot = rows.filter((r) => r.crop === 1 && r.prev === 1);
  const sunOther = rows.filter((r) => r.crop === 1 && r.prev !== 1);
  const catTot = [0, 1, 2, 3].map((k) => rows.reduce((a, r) => a + r.cats[k] * FIELDS[r.i].ha, 0));
  const soldSum = sum(soldV);
  const stockSum = sum(stV);
  const kpis: [string, string, string?][] = [
    [t.kpi[0], money(tot.revenue), season === 1 ? t.kpiRev26(money(soldSum), money(stockSum)) : season === 2 ? t.forecast : undefined],
    [t.kpi[1], money(tot.cost)],
    [t.kpi[2], usd(tot.profit / TOTAL_HA)],
    season === 1 ? [t.kpi[3], tons(sum(stT)), t.kpiStock(money(stockSum))] : [t.kpi[4], money(tot.profit)],
  ];

  // Картка поля
  const cur = open !== null ? r26[open] : null;
  const openField = (i: number) => {
    setOpen(i);
    setWy(r26[i].y);
    setWp(r26[i].price); // без округлення: інакше «Різниця з фактом» не нуль
  };

  // Склад
  const lotName = (i: number) => `${t.crops[lotCrop(i)]} · ${t.cls[LOT_META[i][1]]}`;
  const sellT = Number(sf.t);
  const sellP = Number(sf.price);
  const lotT = s.lots[sf.lot].t;
  const canSell = sellT > 0 && sellT <= lotT && sellP > 0 && sf.buyer.trim() !== "";

  // Витрати
  const shown = log.filter((e) => (fField < 0 || e.f === fField) && (fCat < 0 || OP_CAT[e.op] === fCat));

  // Ціни: склад і план за новими цінами
  const kNew = px.map((d) => 1 + d / 100);
  const r26New = rows26(price26(kNew));
  const tot26New = total(r26New);
  const totPlanNew = total(rowsPlan(kNew));
  const be26 = C4.map((c) => (HARVEST[c] ? r26.reduce((a, r) => (r.crop === c ? a + r.cost * FIELDS[r.i].ha : a), 0) / HARVEST[c] : 0));

  const muted = "text-[#585c65]";
  const panel = "rounded-[18px] border border-black/[0.05] bg-white p-5";
  const input = "h-11 rounded-[10px] border border-black/10 bg-white px-3";
  const btn = "h-11 rounded-[10px] bg-[#b45309] px-4 text-sm font-semibold text-white disabled:opacity-40";
  const btn2 = "h-11 rounded-[10px] border border-black/10 px-4 text-sm font-medium hover:border-black/30";
  const pl = (n: number) => (Math.round(n) < 0 ? "text-[#dc2626]" : "text-[#15803d]");
  const thumb = (c: number, w = "w-[60px] h-10") => (
    <span className={`relative block shrink-0 overflow-hidden rounded-lg ${w}`}><Image src={`/demos/agro/${PHOTO[c]}.jpg`} alt="" fill sizes="60px" className="object-cover" /></span>
  );
  const stack = (cats: number[], w = 1, cls = "h-2 w-[120px]") => {
    const all = sum(cats) || 1;
    return (
      <span className={`flex overflow-hidden rounded-full bg-[#f1efe9] ${cls}`} aria-hidden="true">
        <span className="flex h-full" style={{ width: `${w * 100}%` }}>{cats.map((v, k) => <i key={k} className="block h-full" style={{ width: `${(v / all) * 100}%`, background: CAT_COL[k] }} />)}</span>
      </span>
    );
  };
  const legend = (
    <div className={`mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] ${muted}`}>
      {t.cats.map((c, k) => <span key={c} className="flex items-center gap-1"><i className="inline-block size-2.5 rounded-[2px]" style={{ background: CAT_COL[k] }} />{c}</span>)}
    </div>
  );
  const tip = (text: string, red = false) => <p key={text} className={`mt-3 rounded-r-xl border-l-[3px] px-3 py-2.5 text-[13px] ${red ? "border-[#dc2626] bg-[#fef2f2]" : "border-[#b45309] bg-[#fef7ec]"}`}>{text}</p>;
  const kpiCard = ([label, value, note]: [string, string, string?], cls = "") => (
    <div key={label} className={panel}>
      <p className={`text-xs ${muted}`}>{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums sm:text-[26px] ${cls}`}>{value}</p>
      {note && <p className={`mt-0.5 text-xs ${muted}`}>{note}</p>}
    </div>
  );

  return (
    <div className="min-h-svh bg-[#f7f6f2] text-[#16181d]">
      <div className="flex items-center gap-3 bg-[#16181d] px-4 py-2 text-sm text-[#d4d4d8] sm:px-7">
        <span>{t.demoBar}</span>
        <Link href="/cases" className="ml-auto inline-flex min-h-10 items-center underline-offset-4 hover:underline">← {t.site}</Link>
      </div>
      <header className="flex flex-wrap items-center gap-3 border-b border-black/[0.06] bg-white px-4 py-3 sm:px-7">
        <span className="flex items-center gap-2 font-semibold"><span className="size-7 rounded-lg bg-[#b45309]" aria-hidden="true" />{t.brand}</span>
        <nav aria-label={t.brand} className="grid w-full grid-cols-2 gap-1 sm:ml-6 sm:flex sm:w-auto">
          {t.nav.map((x, i) => <button key={x} type="button" aria-current={nav === i ? "page" : undefined} onClick={() => setNav(i)} className={`h-10 min-w-0 shrink-0 rounded-lg px-3.5 text-sm font-medium ${nav === i ? "bg-[#fef7ec] text-[#b45309]" : `${muted} hover:text-[#16181d]`}`}>{x}</button>)}
        </nav>
      </header>

      <main className="mx-auto grid max-w-[1440px] gap-5 p-4 sm:p-7">
        {nav === 0 && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><h1 className="text-2xl font-semibold tracking-tight">{t.title[season]}</h1><p className={`text-xs ${muted}`}>{season === 2 ? t.subPlan(grp(TOTAL_HA, sep)) : t.sub(t.seasons[season], grp(TOTAL_HA, sep))}</p></div>
              <div role="group" aria-label={t.seasons.join(", ")} className="flex rounded-[10px] bg-[#ebe9e2] p-1">
                {t.seasons.map((p, i) => <button key={p} type="button" aria-pressed={season === i} onClick={() => setSeason(i)} className={`h-10 rounded-lg px-3 text-sm font-medium ${muted} aria-pressed:bg-white aria-pressed:text-[#16181d] aria-pressed:shadow-sm`}>{p}</button>)}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {kpis.map((k, i) => kpiCard(k, i === 2 || (i === 3 && season !== 1) ? pl(tot.profit) : ""))}
            </div>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
              <section className={panel} aria-label={t.tableTitle}>
                <h2 className="font-semibold">{t.tableTitle}</h2>
                <table className="mt-2 w-full text-[13px]">
                  <thead>
                    <tr className={`text-xs ${muted}`}>
                      {t.cols.map((c, i) => <th key={c} scope="col" className={`border-b border-black/[0.06] py-2 font-medium ${i === 0 || i === 2 ? "text-left" : "text-right"} ${i === 1 ? "hidden md:table-cell" : i === 2 ? "hidden pl-6 lg:table-cell" : i === 3 ? "hidden sm:table-cell" : ""}`}>{c}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((r) => (
                      <tr key={r.i} className="border-b border-black/[0.06] text-right last:border-0">
                        <td className="py-2 text-left">
                          <button type="button" onClick={() => openField(r.i)} className="flex min-h-11 items-center gap-3 text-left">
                            {thumb(r.crop, "w-11 h-8 sm:w-[60px] sm:h-10")}
                            <span><b className="block underline-offset-4 hover:underline">{t.field(r.i + 1)} · {t.crops[r.crop]}</b><span className={`text-xs ${muted}`}>{FIELDS[r.i].ha} {t.ha}<span className="md:hidden"> · {dec(r.y)} {t.tha}</span></span></span>
                          </button>
                        </td>
                        <td className="hidden tabular-nums md:table-cell">{dec(r.y)} {t.tha}</td>
                        <td className="hidden py-2 pl-6 text-left lg:table-cell"><span className="grid gap-1">{stack(r.cats, r.cost / maxCost)}<span className={`text-xs tabular-nums ${muted}`}>{usd(r.cost)}</span></span></td>
                        <td className="hidden tabular-nums sm:table-cell">{usd(r.cost / r.y)}</td>
                        <td className={`font-semibold tabular-nums ${pl(r.profit)}`}>{usd(r.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="hidden lg:block">{legend}</div>
              </section>
              <aside className="grid content-start gap-5">
                {season === 1 && (
                  <section className={panel} aria-label={t.stTitle}>
                    <h2 className="font-semibold">{t.stTitle}</h2>
                    <div className="relative my-3 aspect-video overflow-hidden rounded-xl"><Image src="/demos/agro/elevator.jpg" alt="" fill sizes="(max-width: 1280px) 100vw, 320px" className="object-cover" /></div>
                    {s.lots.map((l, i) => l.t > 0 && (
                      <div key={i} className="flex justify-between gap-3 border-b border-black/[0.05] py-2 text-[13px] last:border-0">
                        <span>{lotName(i)} · {tons(l.t)}</span><b className="shrink-0 tabular-nums">${l.price}/{uk ? "т" : "t"} · {money(l.t * l.price)}</b>
                      </div>
                    ))}
                    <button type="button" onClick={() => setNav(2)} className={`mt-3 ${btn2}`}>{t.toStock} →</button>
                  </section>
                )}
                <section className={panel} aria-label={t.todo}>
                  <h2 className="font-semibold">{t.todo}</h2>
                  {losses.map((r) => tip(t.tipLoss(t.field(r.i + 1), dec(r.y), usd(r.cost / r.y), usd(r.price), dec(r.cost / r.price)), true))}
                  {rot.map((r) => tip(t.tipRot(t.field(r.i + 1)) + (season === 2 ? t.tipRotPlan : sunOther.length ? t.tipRotY(dec(r.y), dec(sum(sunOther.map((x) => x.y)) / sunOther.length)) : "")))}
                  {losses.length === 0 && tip(t.tipNoLoss)}
                  {tip(t.tipBest(t.field(sorted[0].i + 1), lc(sorted[0].crop), usd(sorted[0].profit)))}
                  {season !== 2 && <button type="button" onClick={() => setNav(4)} className={`mt-3 ${btn2}`}>{t.toPlan} →</button>}
                </section>
                <section className={panel} aria-label={t.catTitle}>
                  <h2 className="font-semibold">{t.catTitle}</h2>
                  <ul className="mt-3 grid gap-2.5 text-[13px]">
                    {catTot.map((v, k) => (
                      <li key={k}>
                        <div className="flex justify-between gap-3"><span className="flex items-center gap-2"><i className="inline-block size-2.5 rounded-[2px]" style={{ background: CAT_COL[k] }} />{t.cats[k]}</span><span className="tabular-nums">{money(v)} · {Math.round((v / tot.cost) * 100)}%</span></div>
                        <span className="mt-1 block h-1.5 rounded-full bg-[#f1efe9]"><span className="block h-full rounded-full" style={{ width: `${(v / tot.cost) * 100}%`, background: CAT_COL[k] }} /></span>
                      </li>
                    ))}
                  </ul>
                </section>
              </aside>
            </div>
          </>
        )}

        {nav === 1 && (
          <>
            <div><h1 className="text-lg font-semibold">{t.fieldsTitle}</h1><p className={`text-sm ${muted}`}>{t.fieldsSub}</p></div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {r26.map((r) => (
                <button key={r.i} type="button" onClick={() => openField(r.i)} className={`${panel} grid content-start gap-3 p-0 text-left hover:border-black/20`}>
                  <span className="relative block aspect-[16/9] overflow-hidden rounded-t-[18px]"><Image src={`/demos/agro/${PHOTO[r.crop]}.jpg`} alt="" fill sizes="(max-width: 640px) 100vw, 420px" className="object-cover" /></span>
                  <span className="grid gap-2 px-5 pb-5">
                    <span className="flex items-baseline justify-between gap-3"><b>{t.field(r.i + 1)} · {t.crops[r.crop]}</b><span className={`text-xs ${muted}`}>{FIELDS[r.i].ha} {t.ha}</span></span>
                    {stack(r.cats, 1, "h-2 w-full")}
                    <span className="grid grid-cols-3 gap-2 text-[13px]">
                      <span><span className={`block text-xs ${muted}`}>{t.fKpi[0]}</span>{dec(r.y)} {t.tha}</span>
                      <span><span className={`block text-xs ${muted}`}>{t.fKpi[2]}</span>{usd(r.cost / r.y)}</span>
                      <span><span className={`block text-xs ${muted}`}>{t.fKpi[3]}</span><b className={pl(r.profit)}>{usd(r.profit)}</b></span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {nav === 2 && (
          <>
            <div><h1 className="text-lg font-semibold">{t.nav[2]}</h1><p className={`text-sm ${muted}`}>{t.stSub}</p></div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {kpiCard([t.stKpi[0], money(soldSum)])}
              {kpiCard([t.stKpi[1], tons(sum(stT))])}
              {kpiCard([t.stKpi[2], money(stockSum)])}
            </div>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              <section className={`${panel} overflow-x-auto`} aria-label={t.stTitle}>
                <h2 className="font-semibold">{t.stTitle}</h2>
                <table className="mt-2 w-full text-[13px] sm:min-w-[420px]">
                  <thead><tr className={`text-xs ${muted}`}>{t.stCols.map((c, i) => <th key={c} scope="col" className={`border-b border-black/[0.06] py-2 font-medium ${i ? "text-right" : "text-left"}`}>{c}</th>)}</tr></thead>
                  <tbody>
                    {s.lots.map((l, i) => (
                      <tr key={i} className="border-b border-black/[0.06] text-right last:border-0">
                        <td className="py-2 text-left"><span className="flex items-center gap-3"><span className="hidden sm:block">{thumb(lotCrop(i), "w-11 h-8")}</span><span><b className="block">{t.crops[lotCrop(i)]}</b><span className={`text-xs ${muted}`}>{t.cls[LOT_META[i][1]]}</span></span></span></td>
                        <td className="whitespace-nowrap pl-2 tabular-nums">{l.t > 0 ? tons(l.t) : <span className={muted}>{t.soldOut}</span>}</td>
                        <td>
                          <input
                            key={`${i}-${l.price}`}
                            type="number"
                            min={1}
                            inputMode="numeric"
                            defaultValue={l.price}
                            aria-label={t.priceOf(lotName(i))}
                            onBlur={(e) => {
                              const v = Math.round(Number(e.target.value));
                              if (v > 0 && v !== l.price) save({ ...s, lots: s.lots.map((x, j) => (j === i ? { ...x, price: v } : x)) });
                              else e.target.value = String(l.price);
                            }}
                            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                            className="h-10 w-16 rounded-[10px] border border-black/10 px-2 text-right tabular-nums sm:w-20"
                          />
                        </td>
                        <td className="whitespace-nowrap pl-2 font-semibold tabular-nums">{money(l.t * l.price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <form
                className={`${panel} grid content-start gap-3`}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!canSell) return;
                  save({ ...s, lots: s.lots.map((l, i) => (i === sf.lot ? { ...l, t: l.t - sellT } : l)), sales: [{ lot: sf.lot, t: sellT, price: sellP, buyer: sf.buyer.trim(), date: t.today }, ...s.sales] });
                  setSellMsg(t.sold(tons(sellT), money(sellT * sellP)));
                  setSf({ ...sf, t: "", buyer: "" });
                }}
              >
                <h2 className="font-semibold">{t.sell}</h2>
                <label className="grid gap-1 text-sm">{t.lot}<select value={sf.lot} onChange={(e) => { const lot = Number(e.target.value); setSf({ ...sf, lot, price: String(s.lots[lot].price) }); }} className={input}>{s.lots.map((l, i) => <option key={i} value={i} disabled={l.t <= 0}>{lotName(i)} · {tons(l.t)}</option>)}</select></label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1 text-sm">{t.tons}<input type="number" min={1} max={lotT} inputMode="numeric" value={sf.t} onChange={(e) => { setSf({ ...sf, t: e.target.value }); setSellMsg(""); }} aria-invalid={sellT > lotT} className={`${input} min-w-0`} /></label>
                  <label className="grid gap-1 text-sm">{t.price}<input type="number" min={1} inputMode="numeric" value={sf.price} onChange={(e) => setSf({ ...sf, price: e.target.value })} className={`${input} min-w-0`} /></label>
                </div>
                {sellT > lotT && <p className="text-sm text-[#dc2626]">{t.tooMuch(tons(lotT))}</p>}
                <label className="grid gap-1 text-sm">{t.buyer}<input list="vrozhai-buyers" value={sf.buyer} onChange={(e) => setSf({ ...sf, buyer: e.target.value })} className={input} /></label>
                <datalist id="vrozhai-buyers">{t.buyers.map((b) => <option key={b} value={b} />)}</datalist>
                {sellT > 0 && sellP > 0 && <p className={`text-sm ${muted}`}>{tons(sellT)} × ${grp(sellP, sep)} = <b className="text-[#16181d]">{usd(sellT * sellP)}</b></p>}
                <button type="submit" disabled={!canSell} className={btn}>{t.sellBtn}</button>
                <p role="status" className="text-sm font-medium text-[#15803d]">{sellMsg}</p>
              </form>
            </div>
            <section className={`${panel} overflow-x-auto`} aria-label={t.salesTitle}>
              <h2 className="font-semibold">{t.salesTitle}</h2>
              <table className="mt-2 w-full text-[13px] sm:min-w-[560px]">
                <thead><tr className={`text-xs ${muted}`}>{t.salesCols.map((c, i) => <th key={c} scope="col" className={`border-b border-black/[0.06] py-2 font-medium ${i >= 2 && i <= 4 ? "text-right" : "text-left"} ${i === 0 || i === 3 || i === 5 ? "hidden sm:table-cell" : ""}`}>{c}</th>)}</tr></thead>
                <tbody>
                  {s.sales.map((x, i) => (
                    <tr key={i} className="border-b border-black/[0.06] last:border-0">
                      <td className={`hidden py-2.5 sm:table-cell ${muted}`}>{x.date}</td>
                      <td className="py-2.5">{lotName(x.lot)}<span className={`block text-xs sm:hidden ${muted}`}>{x.date} · {x.buyer}</span></td>
                      <td className="whitespace-nowrap pl-2 text-right tabular-nums">{tons(x.t)}</td>
                      <td className="hidden text-right tabular-nums sm:table-cell">{usd(x.price)}</td>
                      <td className="whitespace-nowrap pl-2 text-right font-semibold tabular-nums">{money(x.t * x.price)}</td>
                      <td className="hidden pl-4 sm:table-cell">{x.buyer}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}

        {nav === 3 && (
          <>
            <div><h1 className="text-lg font-semibold">{t.expTitle}</h1><p className={`text-sm ${muted}`}>{t.expSub}</p></div>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
              <section className={`${panel} grid min-w-0 content-start gap-3`} aria-label={t.expTitle}>
                <div className="flex flex-wrap gap-2">
                  <select aria-label={t.fieldL} value={fField} onChange={(e) => { setFField(Number(e.target.value)); setLimit(20); }} className={input}><option value={-1}>{t.allFields}</option>{FIELDS.map((_, i) => <option key={i} value={i}>{t.field(i + 1)} · {t.crops[crop26(i)]}</option>)}</select>
                  <select aria-label={t.expCols[3]} value={fCat} onChange={(e) => { setFCat(Number(e.target.value)); setLimit(20); }} className={`${input} min-w-0 max-w-full`}><option value={-1}>{t.allCats}</option>{t.cats.map((c, k) => <option key={c} value={k}>{c}</option>)}</select>
                </div>
                <p className={`text-sm ${muted}`} aria-live="polite">{t.expTotal(shown.length, money(sum(shown.map((e) => e.sum))))}</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] sm:min-w-[440px]">
                    <thead><tr className={`text-left text-xs ${muted}`}>{t.expCols.map((c, i) => <th key={c} scope="col" className={`border-b border-black/[0.06] py-2 font-medium ${i === 4 ? "text-right" : ""} ${i === 3 ? "hidden md:table-cell" : i === 2 ? "hidden sm:table-cell" : ""}`}>{c}</th>)}</tr></thead>
                    <tbody>
                      {shown.slice(0, limit).map((e, i) => (
                        <tr key={i} className="border-b border-black/[0.06] last:border-0">
                          <td className={`py-2.5 ${muted}`}>{e.date}</td>
                          <td className="py-2"><span className="flex items-center gap-2"><span className="hidden sm:block">{thumb(crop26(e.f), "w-9 h-6")}</span><span>{t.field(e.f + 1)}<span className={`block text-xs sm:hidden ${muted}`}>{t.ops[e.op]}</span></span></span></td>
                          <td className="hidden sm:table-cell">{t.ops[e.op]}</td>
                          <td className="hidden md:table-cell"><span className="flex items-center gap-1.5"><i className="inline-block size-2.5 shrink-0 rounded-[2px]" style={{ background: CAT_COL[OP_CAT[e.op]] }} />{t.cats[OP_CAT[e.op]]}</span></td>
                          <td className="whitespace-nowrap pl-2 text-right font-semibold tabular-nums">{usd(e.sum)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {shown.length > limit && <button type="button" onClick={() => setLimit(limit + 20)} className={`justify-self-start ${btn2}`}>{t.more}</button>}
              </section>
              <form
                className={`${panel} grid content-start gap-3`}
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = Math.round(Number(ef.sum));
                  if (!(v > 0)) return;
                  save({ ...s, exp: [{ f: ef.f, op: ef.op, sum: v, date: t.today }, ...s.exp] });
                  setExpMsg(t.added(usd(v), t.field(ef.f + 1)));
                  setEf({ ...ef, sum: "" });
                }}
              >
                <h2 className="font-semibold">{t.add}</h2>
                <label className="grid gap-1 text-sm">{t.fieldL}<select value={ef.f} onChange={(e) => setEf({ ...ef, f: Number(e.target.value) })} className={input}>{FIELDS.map((f, i) => <option key={i} value={i}>{t.field(i + 1)} · {t.crops[crop26(i)]} · {f.ha} {t.ha}</option>)}</select></label>
                <label className="grid gap-1 text-sm">{t.opL}<select value={ef.op} onChange={(e) => setEf({ ...ef, op: Number(e.target.value) })} className={input}>{t.ops.map((o, k) => <option key={o} value={k}>{o}</option>)}</select></label>
                <label className="grid gap-1 text-sm">{t.sumL}<input type="number" min={1} inputMode="numeric" value={ef.sum} onChange={(e) => { setEf({ ...ef, sum: e.target.value }); setExpMsg(""); }} className={input} /></label>
                {Number(ef.sum) > 0 && <p className={`text-sm ${muted}`}>+{usd(Number(ef.sum) / FIELDS[ef.f].ha)} {t.perHa}</p>}
                <button type="submit" disabled={!(Number(ef.sum) > 0)} className={btn}>{t.addBtn}</button>
                <p role="status" className="text-sm font-medium text-[#15803d]">{expMsg}</p>
              </form>
            </div>
          </>
        )}

        {nav === 4 && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><h1 className="text-lg font-semibold">{t.pTitle}</h1><p className={`max-w-2xl text-sm ${muted}`}>{t.pSub}</p></div>
              {s.plan.some((c, i) => c !== PLAN0[i]) && <button type="button" onClick={() => save({ ...s, plan: PLAN0 })} className={btn2}>{t.pReset}</button>}
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-live="polite">
              {kpiCard([t.pKpi[0], money(totPlan.revenue)])}
              {kpiCard([t.pKpi[1], money(totPlan.cost)])}
              {kpiCard([t.pKpi[2], money(totPlan.profit)], pl(totPlan.profit))}
              {kpiCard([t.pKpi[3], signed(totPlan.profit - tot26.profit), `2026: ${money(tot26.profit)}`], pl(totPlan.profit - tot26.profit))}
            </div>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
              <section className={panel} aria-label={t.pTitle}>
                <ul className="grid">
                  {rPlan.map((r) => {
                    const was = r26[r.i];
                    const diff = (r.profit - was.profit) * FIELDS[r.i].ha;
                    return (
                      <li key={r.i} className="grid gap-x-4 gap-y-2 border-b border-black/[0.06] py-3 text-[13px] last:border-0 md:grid-cols-[minmax(0,1fr)_170px_minmax(0,1fr)] md:items-center">
                        <span className="flex items-center gap-3">
                          {thumb(r.crop, "w-11 h-8")}
                          <span><b className="block">{t.field(r.i + 1)} · {FIELDS[r.i].ha} {t.ha}</b><span className={`text-xs ${muted}`}>{t.was26}: {lc(was.crop)}, <span className={pl(was.profit)}>{usd(was.profit)}</span>/{t.ha}</span></span>
                        </span>
                        <select aria-label={`${t.field(r.i + 1)}: ${t.crop27}`} value={s.plan[r.i]} onChange={(e) => save({ ...s, plan: s.plan.map((c, j) => (j === r.i ? Number(e.target.value) : c)) })} className={`${input} h-10`}>
                          {t.crops.map((c, k) => <option key={c} value={k}>{c}</option>)}
                        </select>
                        <span className="flex items-baseline justify-between gap-3 md:justify-end">
                          <span className={muted}>{dec(r.y)} {t.tha}</span>
                          <b className={`tabular-nums ${pl(r.profit)}`}>{usd(r.profit)}/{t.ha}</b>
                          <span className={`w-20 text-right text-xs tabular-nums ${pl(diff)}`}>{signed(diff)}</span>
                        </span>
                        {r.crop === 1 && r.prev === 1 && <p className="rounded-r-xl border-l-[3px] border-[#dc2626] bg-[#fef2f2] px-3 py-2 md:col-span-3">{t.rotWarn}</p>}
                      </li>
                    );
                  })}
                </ul>
              </section>
              <section className={`${panel} h-fit overflow-x-auto`} aria-label={t.refTitle}>
                <h2 className="font-semibold">{t.refTitle}</h2>
                <table className="mt-2 w-full text-[13px]">
                  <thead><tr className={`text-xs ${muted}`}>{t.refCols.map((c, i) => <th key={c} scope="col" className={`border-b border-black/[0.06] py-2 font-medium ${i ? "text-right" : "text-left"}`}>{c}</th>)}</tr></thead>
                  <tbody>
                    {REF.map((r, c) => (
                      <tr key={c} className="border-b border-black/[0.06] text-right last:border-0">
                        <td className="py-2.5 text-left font-medium">{t.crops[c]}</td>
                        <td className="tabular-nums">{dec(r.y)}</td>
                        <td className="tabular-nums">{usd(r.p)}</td>
                        <td className="tabular-nums">{usd(r.c)}</td>
                        <td className={`font-semibold tabular-nums ${pl(r.y * r.p - r.c)}`}>{usd(r.y * r.p - r.c)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
          </>
        )}

        {nav === 5 && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><h1 className="text-lg font-semibold">{t.prTitle}</h1><p className={`max-w-3xl text-sm ${muted}`}>{t.prSub}</p></div>
              {px.some((d) => d !== 0) && <button type="button" onClick={() => setPx(ONE.map(() => 0))} className={btn2}>{t.prReset}</button>}
            </div>
            <div className="grid grid-cols-2 gap-3" aria-live="polite">
              {kpiCard([t.prRes[0], money(tot26New.profit), signed(tot26New.profit - tot26.profit)], pl(tot26New.profit))}
              {kpiCard([t.prRes[1], money(totPlanNew.profit), signed(totPlanNew.profit - totPlan.profit)], pl(totPlanNew.profit))}
            </div>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
              <section className={panel} aria-label={t.prTitle}>
                <ul className="grid">
                  {C4.map((c) => (
                    <li key={c} className="grid items-center gap-x-4 gap-y-1 border-b border-black/[0.06] py-3 text-[13px] last:border-0 md:grid-cols-[200px_minmax(0,1fr)_120px]">
                      <span className="flex items-center gap-3">{thumb(c, "w-11 h-8")}<span><b className="block">{t.crops[c]}</b><span className={`text-xs ${muted}`}>{stT[c] > 0 ? t.prStock(tons(stT[c])) : " "}</span></span></span>
                      <label className="grid">
                        <span className="sr-only">{t.crops[c]}, %</span>
                        <input type="range" min={-30} max={30} value={px[c]} onChange={(e) => setPx(px.map((d, k) => (k === c ? Number(e.target.value) : d)))} className="h-11 min-w-0 accent-[#b45309]" />
                        {be26[c] > 0 && <span className={`text-xs ${muted}`}>{t.prBe(usd(be26[c]))}</span>}
                      </label>
                      <span className="text-right tabular-nums"><b className="block">{usd(REF[c].p * kNew[c])}/{uk ? "т" : "t"}</b><span className={`text-xs ${px[c] > 0 ? "text-[#15803d]" : px[c] < 0 ? "text-[#dc2626]" : muted}`}>{px[c] > 0 ? "+" : px[c] < 0 ? "−" : ""}{Math.abs(px[c])}%</span></span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className={`${panel} h-fit`} aria-label={t.prCols[2]}>
                <table className="w-full text-[13px]">
                  <thead><tr className={`text-xs ${muted}`}>{t.prCols.map((c, i) => <th key={c} scope="col" className={`border-b border-black/[0.06] py-2 font-medium ${i ? "text-right" : "text-left"}`}>{c}</th>)}</tr></thead>
                  <tbody>
                    {r26New.map((r) => (
                      <tr key={r.i} className="border-b border-black/[0.06] text-right last:border-0">
                        <td className="py-2 text-left">{t.field(r.i + 1)} <span className={muted}>· {lc(r.crop)}</span></td>
                        <td className={`tabular-nums ${pl(r26[r.i].profit)}`}>{usd(r26[r.i].profit)}</td>
                        <td className={`font-semibold tabular-nums ${pl(r.profit)}`}>{usd(r.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
          </>
        )}
      </main>

      <footer className={`flex flex-wrap items-center gap-4 border-t border-black/10 px-4 py-5 text-sm sm:px-7 ${muted}`}>
        <p className="mr-auto max-w-md">{t.demo}</p>
        <button
          type="button"
          onClick={() => {
            localStorage.removeItem(key);
            setS(makeEmpty(lang));
            setOpen(null);
            setSf(SELL0);
            setSellMsg("");
            setEf(EXP0);
            setExpMsg("");
            setFField(-1);
            setFCat(-1);
            setLimit(20);
            setPx(ONE.map(() => 0));
            setSeason(1);
          }}
          className="h-11 rounded-full border border-black/15 px-4 hover:border-black/40"
        >
          {t.reset}
        </button>
      </footer>

      {cur && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setOpen(null)}>
          <section role="dialog" aria-modal="true" tabIndex={-1} aria-label={`${t.card}: ${t.field(cur.i + 1)}`} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === "Escape" && setOpen(null)} className="flex h-full w-full max-w-lg flex-col overflow-y-auto bg-white">
            <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-4">
              <div><h2 className="font-semibold">{t.field(cur.i + 1)} · {t.crops[cur.crop]} · {FIELDS[cur.i].ha} {t.ha}</h2><p className={`text-xs ${muted}`}>{t.season26} · {t.plan27(lc(s.plan[cur.i]))}</p></div>
              <button type="button" autoFocus onClick={() => setOpen(null)} className={`h-11 shrink-0 px-2 text-sm ${muted}`}>{t.close}</button>
            </div>
            <div className="grid gap-5 p-5 text-sm">
              <div className="relative aspect-video overflow-hidden rounded-xl"><Image src={`/demos/agro/${PHOTO[cur.crop]}.jpg`} alt={t.crops[cur.crop]} fill sizes="512px" className="object-cover" /></div>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[`${dec(cur.y)} ${t.tha}`, `${usd(cur.price)}/${uk ? "т" : "t"}`, usd(cur.cost / cur.y), usd(cur.profit), money(cur.profit * FIELDS[cur.i].ha)].map((v, k) => (
                  <div key={k}><dt className={`text-xs ${muted}`}>{t.fKpi[k]}</dt><dd className={`font-semibold tabular-nums ${k >= 3 ? pl(cur.profit) : ""}`}>{v}</dd></div>
                ))}
              </dl>
              <section aria-label={t.byCat}>
                <h3 className="font-semibold">{t.byCat}</h3>
                <div className="mt-2">{stack(cur.cats, 1, "h-2.5 w-full")}</div>
                <dl className="mt-3 grid gap-1.5">
                  {cur.cats.map((v, k) => <div key={k} className="flex justify-between gap-3"><dt className="flex items-center gap-2"><i className="inline-block size-2.5 shrink-0 rounded-[2px]" style={{ background: CAT_COL[k] }} />{t.cats[k]}</dt><dd className="shrink-0 tabular-nums">{usd(v)} <span className={muted}>{t.perHa} · {money(v * FIELDS[cur.i].ha)}</span></dd></div>)}
                </dl>
              </section>
              <section aria-label={t.byOp}>
                <h3 className="font-semibold">{t.byOp}</h3>
                <dl className="mt-2 grid gap-1.5">
                  {opsHa[cur.i].map((v, o) => v > 0 && <div key={o} className="flex justify-between gap-3"><dt className={muted}>{t.ops[o]}</dt><dd className="shrink-0 tabular-nums">{usd(v)} <span className={muted}>· {money(v * FIELDS[cur.i].ha)}</span></dd></div>)}
                  <div className="flex justify-between gap-3 border-t border-black/[0.06] pt-1.5 font-semibold"><dt>{t.costTotal}</dt><dd className="tabular-nums">{usd(cur.cost)} {t.perHa}</dd></div>
                </dl>
              </section>
              <section aria-label={t.yieldHist}>
                <h3 className="font-semibold">{t.yieldHist}</h3>
                <ul className="mt-2 grid gap-2">
                  {FIELDS[cur.i].hist.map(([c, y], k) => (
                    <li key={k} className="grid grid-cols-[110px_minmax(0,1fr)_64px] items-center gap-3">
                      <span>{2024 + k} <span className={muted}>· {lc(c)}</span></span>
                      <span className="block h-2 rounded-full bg-[#f1efe9]"><span className={`block h-full rounded-full ${y < REF[c].y * 0.75 ? "bg-[#dc2626]" : "bg-[#b45309]"}`} style={{ width: `${Math.min(100, (y / (REF[c].y * 1.3)) * 100)}%` }} /></span>
                      <span className="text-right tabular-nums">{dec(y)}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section aria-label={t.whatIf} className="rounded-xl bg-[#f7f6f2] p-4">
                <h3 className="font-semibold">{t.whatIf}</h3>
                <p className={`text-xs ${muted}`}>{t.whatIfSub}</p>
                <label className="mt-3 grid gap-1">
                  <span className="flex justify-between">{t.wYield}<b className="tabular-nums">{dec(wy)}</b></span>
                  <input type="range" min={Math.round(cur.y * 4) / 10} max={Math.round(Math.max(cur.y * 1.6, REF[cur.crop].y * 1.3) * 10) / 10} step={0.1} value={wy} onChange={(e) => setWy(Number(e.target.value))} className="h-10 accent-[#b45309]" />
                </label>
                <label className="grid gap-1">
                  <span className="flex justify-between">{t.wPrice}<b className="tabular-nums">{usd(wp)}</b></span>
                  <input type="range" min={Math.round(cur.price * 0.7)} max={Math.round(cur.price * 1.3)} step={1} value={wp} onChange={(e) => setWp(Number(e.target.value))} className="h-10 accent-[#b45309]" />
                </label>
                <dl className="mt-2 grid grid-cols-3 gap-2" aria-live="polite">
                  {[usd(wy * wp - cur.cost), money((wy * wp - cur.cost) * FIELDS[cur.i].ha), signed((wy * wp - cur.cost - cur.profit) * FIELDS[cur.i].ha)].map((v, k) => (
                    <div key={k}><dt className={`text-xs ${muted}`}>{t.wRes[k]}</dt><dd className={`font-semibold tabular-nums ${pl(k === 2 ? wy * wp - cur.cost - cur.profit : wy * wp - cur.cost)}`}>{v}</dd></div>
                  ))}
                </dl>
                <p className={`mt-2 text-xs ${muted}`}>{t.breakEven(dec(cur.cost / wp), usd(cur.cost / wy))}</p>
                <button type="button" onClick={() => { setWy(cur.y); setWp(cur.price); }} className={`mt-3 bg-white ${btn2}`}>{t.wReset}</button>
              </section>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
