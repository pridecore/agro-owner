"use client";

// Демо «Врожай»: кабінет власника агрогосподарства, 9 полів, 1 240 га, сезон 2026.
// Огляд сезону 2026 (виручка, витрати, прибуток полів, що потребує уваги, звіт власнику), картка поля з витратами за операціями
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
const OP_DATE = [
  "15.01",
  "02.04",
  "20.03",
  "18.05",
  "28.03",
  "",
  "30.09",
  "31.10",
];
const HARVEST_DATE = ["24.07", "22.09", "18.10", "12.07"];
// Витрати на гектар за операціями для кожної культури, $ (сезон 2026)
const OPS = [
  [110, 70, 190, 85, 65, 55, 40, 45], // пшениця, разом 660
  [110, 120, 110, 95, 60, 50, 35, 40], // соняшник, 620
  [110, 160, 230, 80, 70, 75, 95, 50], // кукурудза, 870
  [110, 85, 200, 110, 65, 55, 40, 45], // ріпак, 710
];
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
  {
    ha: 142,
    hist: [
      [0, 5.6],
      [1, 2.8],
      [0, 6.4],
    ],
    k: 1,
    q: 1.05,
  },
  {
    ha: 118,
    hist: [
      [2, 7.8],
      [0, 5.9],
      [1, 3.0],
    ],
    k: 0.97,
    q: 1,
  },
  {
    ha: 186,
    hist: [
      [1, 2.7],
      [2, 7.4],
      [0, 2.9],
    ],
    k: 1.02,
    q: 0.85,
  },
  {
    ha: 96,
    hist: [
      [2, 7.2],
      [0, 6.1],
      [3, 3.2],
    ],
    k: 1,
    q: 1,
  },
  {
    ha: 220,
    hist: [
      [0, 5.4],
      [2, 8.1],
      [1, 3.1],
    ],
    k: 0.95,
    q: 1.02,
  },
  {
    ha: 134,
    hist: [
      [0, 5.8],
      [1, 2.9],
      [2, 8.6],
    ],
    k: 1.03,
    q: 0.98,
  },
  {
    ha: 164,
    hist: [
      [3, 2.9],
      [0, 6.0],
      [2, 9.2],
    ],
    k: 1,
    q: 1.06,
  },
  {
    ha: 88,
    hist: [
      [2, 7.0],
      [1, 2.6],
      [1, 2.4],
    ],
    k: 0.98,
    q: 0.9,
  },
  {
    ha: 92,
    hist: [
      [1, 2.5],
      [3, 3.0],
      [0, 5.8],
    ],
    k: 1.01,
    q: 0.97,
  },
];
const TOTAL_HA = FIELDS.reduce((a, f) => a + f.ha, 0);
const crop26 = (i: number) => FIELDS[i].hist[2][0];
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const dateKey = (d: string) =>
  Number(d.slice(3, 5)) * 100 + Number(d.slice(0, 2));

// Журнал витрат 2026: операції за нормами культури на кожному полі плюс позапланові роботи
type Exp = { f: number; op: number; sum: number; date: string };
const BASE_LOG: Exp[] = [
  ...FIELDS.flatMap((f, i) =>
    OPS[crop26(i)].map((v, op) => ({
      f: i,
      op,
      sum: Math.round(v * f.k * f.ha),
      date: op === 5 ? HARVEST_DATE[crop26(i)] : OP_DATE[op],
    })),
  ),
  { f: 2, op: 3, sum: 7070, date: "09.06" }, // повторне обприскування проти хвороби
  { f: 6, op: 6, sum: 5400, date: "12.10" }, // додаткове сушіння вологої кукурудзи
  { f: 7, op: 3, sum: 2600, date: "02.06" },
].sort((a, b) => dateKey(b.date) - dateKey(a.date));

// Зібрано у 2026 за культурами, т. HARVEST_X без округлення - для ціни культури, щоб виручка полів = продане + склад до долара
const HARVEST_X = C4.map((c) =>
  FIELDS.reduce(
    (a, f) => (f.hist[2][0] === c ? a + f.ha * f.hist[2][1] : a),
    0,
  ),
);
const HARVEST = HARVEST_X.map(Math.round);
// Партії на складі: [культура, клас]
const LOT_META: [number, number][] = [
  [0, 0],
  [0, 1],
  [1, 2],
  [2, 1],
  [3, 2],
];
// Продажі до сьогодні: [партія, т, ціна, покупець, дата]
const SALES0: [number, number, number, number, string][] = [
  [3, 600, 172, 2, "05.11"],
  [2, 500, 440, 1, "14.10"],
  [0, 900, 209, 0, "08.08"],
  [4, 200, 425, 1, "20.07"],
];
const rest = (c: number) =>
  HARVEST[c] -
  SALES0.reduce((a, x) => (LOT_META[x[0]][0] === c ? a + x[1] : a), 0);
const W2 = Math.round(rest(0) * 0.7);
const LOTS0 = [W2, rest(0) - W2, rest(1), rest(2), rest(3)].map((t, i) => ({
  t,
  price: [218, 205, 455, 176, 432][i],
}));
const PLAN0 = [2, 0, 1, 0, 0, 1, 1, 0, 3];

type Row = {
  i: number;
  crop: number;
  prev: number;
  y: number;
  price: number;
  cats: number[];
  cost: number;
  profit: number;
};
const byCat = (ops: number[]) =>
  [0, 1, 2, 3].map((c) =>
    ops.reduce((a, v, o) => (OP_CAT[o] === c ? a + v : a), 0),
  );
const mk = (
  i: number,
  crop: number,
  prev: number,
  y: number,
  price: number,
  ops: number[],
): Row => {
  const cats = byCat(ops);
  const cost = sum(cats);
  return { i, crop, prev, y, price, cats, cost, profit: y * price - cost };
};
const planRow = (i: number, crop: number, price: number) => {
  const f = FIELDS[i];
  const rot = crop === 1 && crop26(i) === 1;
  return mk(
    i,
    crop,
    crop26(i),
    REF[crop].y * f.q * (rot ? ROT : 1),
    price,
    OPS[crop].map((v) => (v * REF[crop].c * f.k) / sum(OPS[crop])),
  );
};
const total = (rows: Row[]) =>
  rows.reduce(
    (a, r) => {
      const ha = FIELDS[r.i].ha;
      return {
        revenue: a.revenue + r.y * r.price * ha,
        cost: a.cost + r.cost * ha,
        profit: a.profit + r.profit * ha,
      };
    },
    { revenue: 0, cost: 0, profit: 0 },
  );

const T = {
  uk: {
    brand: "Врожай",
    demoBar: "Демо-платформа · Приклад",
    site: "Сайт розробника",
    nav: ["Огляд", "Поля", "Склад і продажі", "Витрати", "План 2027", "Ціни"],
    crops: ["Пшениця", "Соняшник", "Кукурудза", "Ріпак"],
    cats: [
      "Оренда землі",
      "Насіння, добрива, ЗЗР",
      "Техніка й пальне",
      "Люди та інше",
    ],
    ops: [
      "Оренда землі",
      "Насіння",
      "Добрива",
      "Засоби захисту рослин",
      "Обробіток ґрунту й сівба",
      "Збирання",
      "Пальне, транспорт, сушіння",
      "Зарплата та інше",
    ],
    field: (n: number) => `Поле ${n}`,
    ha: "га",
    tha: "т/га",
    title: "Скільки заробило кожне поле",
    sub: (ha: string) =>
      `Сезон 2026 · 9 полів · ${ha} га · дані з обліку робіт, складу й продажів`,
    catTitle: "Структура витрат",
    stTitle: "Зерно на складі",
    fieldsTitle: "Поля сезону 2026",
    fieldsSub:
      "Відкрийте поле, щоб побачити витрати за операціями й порахувати сценарій.",
    card: "Картка поля",
    season26: "Сезон 2026",
    fKpi: [
      "Врожайність",
      "Ціна",
      "Собівартість т",
      "Прибуток / га",
      "Прибуток з поля",
    ],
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
    breakEven: (y: string, p: string) =>
      `Беззбитковість: ${y} т/га при цій ціні або ${p}/т при цій врожайності.`,
    wReset: "Повернути факт",
    plan27: (c: string) => `У плані 2027: ${c}`,
    close: "Закрити",
    stSub:
      "Ціну партії можна змінити: вартість складу й прибуток полів перерахуються.",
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
    sold: (tn: string, v: string) =>
      `Продано ${tn} на суму ${v}, склад і виручку перераховано.`,
    salesTitle: "Продажі",
    salesCols: ["Дата", "Зерно", "Тонн", "Ціна", "Сума", "Покупець"],
    buyers: [
      "Агротрейд Південь",
      "Олійний завод «Степ Демо»",
      "Комбікормовий завод «Нива Демо»",
      "Портовий термінал «Дунай Демо»",
    ],
    expTitle: "Журнал витрат",
    expSub:
      "Кожна витрата привʼязана до поля й операції і входить у собівартість поля.",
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
    added: (v: string, f: string) =>
      `Додано ${v}, ${f}. Собівартість поля перераховано.`,
    today: "сьогодні",
    pTitle: "План сезону 2027",
    pSub: "Оберіть культуру для кожного поля. Врожайність, ціна й витрати беруться з довідника з поправкою на ґрунт поля.",
    pKpi: ["Прогноз виручки", "Витрати", "Прибуток", "Різниця з 2026"],
    crop27: "Культура на 2027",
    was26: "у 2026",
    rotWarn: "Соняшник другий рік поспіль: прогноз врожайності знижено на 20%.",
    refTitle: "Довідник культур на 2027",
    refCols: [
      "Культура",
      "Врожайність",
      "Ціна",
      "Витрати на га",
      "Прибуток / га",
    ],
    pReset: "Скинути план",
    prTitle: "Ціни на зерно",
    prSub:
      "Посуньте ціну культури й подивіться, як зміниться прибуток. Продане зерно вже має ціну, тому на 2026 впливає лише те, що лежить на складі. План 2027 рахується від ціни довідника.",
    prStock: (v: string) => `на складі ${v}`,
    prBe: (v: string) => `беззбиткова ціна 2026: ${v}/т`,
    prRes: ["Прибуток 2026", "Прибуток плану 2027"],
    prCols: ["Поле", "Прибуток / га 2026", "За новими цінами"],
    prReset: "Повернути поточні ціни",
    ovKpi: ["Виручка 2026", "Витрати", "Прибуток", "Зерно на складі"],
    ovRevSub: (sold: string, stock: string) =>
      `продано ${sold} + склад ${stock}`,
    ovCostSub: (n: string) => `${n} у журналі витрат`,
    ovProfitSub: (v: string) => `виручка мінус витрати, ${v} на га`,
    ovStockSub: (v: string) => `${v} за цінами партій, входить у виручку`,
    entries: ["запис", "записи", "записів"],
    fieldsIn: ["полі", "полях", "полях"],
    barsTitle: "Прибуток і збиток за полями",
    barsSub:
      "Сезон 2026, від найприбутковішого. Натисніть поле, щоб відкрити картку.",
    legend: ["Виручка", "Витрати"],
    attention: "Потребує уваги",
    attLoss: (f: string, v: string) => `${f} у мінусі: ${v} за сезон`,
    attOver: (n: string, v: string) => `Витрати понад норму на ${n}: +${v}`,
    attCheap: (l: string, p: string, be: string) =>
      `${l}: ціна ${p}/т нижча за собівартість ${be}/т`,
    attStock: (tn: string, v: string) =>
      `На складі ${tn} зерна на ${v} чекає продажу`,
    attRot: (f: string) => `План 2027: ${f}, соняшник другий рік поспіль`,
    allClear: "Зараз нічого не потребує уваги.",
    structSub: (v: string) => `Сезон 2026 за операціями, разом ${v}`,
    report: "Звіт власнику",
    reportSub: "Щопонеділка в Telegram о 08:00",
    repHead: "Врожай · підсумок тижня",
    repProfit: (p: string, ha: string) => `Прибуток сезону ${p}, ${ha} на га.`,
    repSales: (sold: string, tn: string, v: string) =>
      `Продано зерна на ${sold}, на складі ${tn} на ${v}.`,
    repBest: (f: string, v: string) => `Найкраще поле: ${f}, ${v}.`,
    repLoss: (f: string) => `У мінусі: ${f}.`,
    repNoLoss: "Збиткових полів немає.",
    repOver: (v: string, n: string) => `Понад норму витрачено ${v} на ${n}.`,
    demo: "Демо-проєкт. Дані вигадані, зміни зберігаються лише у вашому браузері.",
    reset: "Скинути демо",
  },
  en: {
    brand: "Vrozhai",
    demoBar: "Demo platform · Example",
    site: "Developer's site",
    nav: [
      "Overview",
      "Fields",
      "Storage & sales",
      "Expenses",
      "Plan 2027",
      "Prices",
    ],
    crops: ["Wheat", "Sunflower", "Corn", "Rapeseed"],
    cats: [
      "Land rent",
      "Seeds, fertiliser, crop protection",
      "Machinery and fuel",
      "People and other",
    ],
    ops: [
      "Land rent",
      "Seeds",
      "Fertiliser",
      "Crop protection",
      "Tillage and sowing",
      "Harvesting",
      "Fuel, transport, drying",
      "Wages and other",
    ],
    field: (n: number) => `Field ${n}`,
    ha: "ha",
    tha: "t/ha",
    title: "What each field earned",
    sub: (ha: string) =>
      `Season 2026 · 9 fields · ${ha} ha · data from field work, storage and sales records`,
    catTitle: "Cost structure",
    stTitle: "Grain in storage",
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
    breakEven: (y: string, p: string) =>
      `Break-even: ${y} t/ha at this price or ${p}/t at this yield.`,
    wReset: "Back to actual",
    plan27: (c: string) => `In plan 2027: ${c}`,
    close: "Close",
    stSub:
      "You can change a lot's price: storage value and field profit recalculate.",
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
    sold: (tn: string, v: string) =>
      `Sold ${tn} for ${v}; storage and revenue recalculated.`,
    salesTitle: "Sales",
    salesCols: ["Date", "Grain", "Tonnes", "Price", "Amount", "Buyer"],
    buyers: [
      "Agrotrade South",
      "Step Demo oil plant",
      "Nyva Demo feed mill",
      "Danube Demo port terminal",
    ],
    expTitle: "Expense log",
    expSub:
      "Every expense is tied to a field and an operation and goes into that field's costs.",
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
    added: (v: string, f: string) =>
      `Added ${v}, ${f}. Field costs recalculated.`,
    today: "today",
    pTitle: "Season plan 2027",
    pSub: "Choose a crop for each field. Yield, price and costs come from the reference table, adjusted for the field's soil.",
    pKpi: ["Forecast revenue", "Costs", "Profit", "Difference from 2026"],
    crop27: "Crop for 2027",
    was26: "in 2026",
    rotWarn:
      "Sunflower for the second year in a row: forecast yield reduced by 20%.",
    refTitle: "Crop reference table for 2027",
    refCols: ["Crop", "Yield", "Price", "Cost per ha", "Profit / ha"],
    pReset: "Reset plan",
    prTitle: "Grain prices",
    prSub:
      "Move a crop's price and see how profit changes. Grain already sold has its price, so for 2026 only what is in storage is affected. Plan 2027 is based on the reference price.",
    prStock: (v: string) => `${v} in storage`,
    prBe: (v: string) => `2026 break-even price: ${v}/t`,
    prRes: ["Profit 2026", "Plan 2027 profit"],
    prCols: ["Field", "Profit / ha 2026", "At new prices"],
    prReset: "Back to current prices",
    ovKpi: ["Revenue 2026", "Costs", "Profit", "Grain in storage"],
    ovRevSub: (sold: string, stock: string) =>
      `${sold} sold + ${stock} in storage`,
    ovCostSub: (n: string) => `${n} in the expense log`,
    ovProfitSub: (v: string) => `revenue minus costs, ${v} per ha`,
    ovStockSub: (v: string) => `${v} at lot prices, included in revenue`,
    entries: ["entry", "entries", "entries"],
    fieldsIn: ["field", "fields", "fields"],
    barsTitle: "Profit and loss by field",
    barsSub:
      "Season 2026, most profitable first. Tap a field to open its card.",
    legend: ["Revenue", "Costs"],
    attention: "Needs attention",
    attLoss: (f: string, v: string) => `${f} is loss-making: ${v} this season`,
    attOver: (n: string, v: string) => `Costs above the norm on ${n}: +${v}`,
    attCheap: (l: string, p: string, be: string) =>
      `${l}: price ${p}/t is below the cost of ${be}/t`,
    attStock: (tn: string, v: string) =>
      `${tn} of grain worth ${v} waiting to be sold`,
    attRot: (f: string) =>
      `Plan 2027: ${f}, sunflower for the second year in a row`,
    allClear: "Nothing needs attention right now.",
    structSub: (v: string) => `Season 2026 by operation, ${v} in total`,
    report: "Report to the owner",
    reportSub: "Every Monday in Telegram at 08:00",
    repHead: "Vrozhai · weekly summary",
    repProfit: (p: string, ha: string) => `Season profit ${p}, ${ha} per ha.`,
    repSales: (sold: string, tn: string, v: string) =>
      `Grain sold for ${sold}, ${tn} in storage worth ${v}.`,
    repBest: (f: string, v: string) => `Best field: ${f}, ${v}.`,
    repLoss: (f: string) => `Loss-making: ${f}.`,
    repNoLoss: "No loss-making fields.",
    repOver: (v: string, n: string) => `${v} spent above the norm on ${n}.`,
    demo: "Demo project. Data is made up; changes stay in your browser only.",
    reset: "Reset demo",
  },
};

type Sale = {
  lot: number;
  t: number;
  price: number;
  buyer: string;
  date: string;
};
type Saved = {
  lots: { t: number; price: number }[];
  sales: Sale[];
  exp: Exp[];
  plan: number[];
};
const makeEmpty = (lang: "uk" | "en"): Saved => ({
  lots: LOTS0,
  sales: SALES0.map(([lot, t, price, b, date]) => ({
    lot,
    t,
    price,
    buyer: T[lang].buyers[b],
    date,
  })),
  exp: [],
  plan: PLAN0,
});
const ONE = [1, 1, 1, 1];
const SELL0 = { lot: 3, t: "", price: String(LOTS0[3].price), buyer: "" };
const EXP0 = { f: 0, op: 3, sum: "" };
// Відмінок за числом: 1 / 2–4 / 5+, 11–14 - як 5+
const plural = (n: number, f: string[]) =>
  n % 10 === 1 && n % 100 !== 11
    ? f[0]
    : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)
      ? f[1]
      : f[2];
// Кольори операцій у структурі витрат
const OP_COL = [
  "#16181d",
  "#7c2d12",
  "#b45309",
  "#d97706",
  "#57534e",
  "#a8a29e",
  "#d6d3d1",
  "#ece9e3",
];
const grp = (n: number, sep: string) =>
  String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, sep);

export function Vrozhai({ locale }: { locale: string }) {
  const lang = locale === "en" ? "en" : "uk";
  const t = T[lang];
  const uk = lang === "uk";
  const key = `vrozhai:${lang}:v1`;
  const [s, setS] = useState<Saved>(() => makeEmpty(lang));
  const [nav, setNav] = useState(0);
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
          Array.isArray(v?.lots) &&
          v.lots.length === LOT_META.length &&
          v.lots.every(
            (l: { t: unknown; price: unknown }) =>
              typeof l?.t === "number" && typeof l?.price === "number",
          ) &&
          Array.isArray(v?.sales) &&
          Array.isArray(v?.exp) &&
          v.exp.every(
            (e: Exp) =>
              FIELDS[e?.f] &&
              OP_CAT[e?.op] !== undefined &&
              typeof e?.sum === "number",
          ) &&
          Array.isArray(v?.plan) &&
          v.plan.length === FIELDS.length &&
          v.plan.every((c: number) => REF[c]);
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
    if (a >= 1e6)
      return `${neg(n)}$${uk ? `${(a / 1e6).toFixed(2).replace(".", ",")} млн` : `${(a / 1e6).toFixed(2)}M`}`;
    if (a >= 1e4)
      return `${neg(n)}$${Math.round(a / 1e3)}${uk ? " тис." : "K"}`;
    return usd(n);
  };
  const signed = (n: number) => `${Math.round(n) > 0 ? "+" : ""}${money(n)}`;
  const dec = (n: number, d = 1) =>
    uk ? n.toFixed(d).replace(".", ",") : n.toFixed(d);
  const tons = (n: number) => `${grp(n, sep)} ${uk ? "т" : "t"}`;
  const lc = (c: number) => t.crops[c].toLowerCase();

  // Дані 2026: витрати полів з журналу, ціна культури = (продане + склад за поточною ціною) / зібране
  const log = [...s.exp, ...BASE_LOG];
  const lotCrop = (i: number) => LOT_META[i][0];
  const soldV = C4.map((c) =>
    s.sales.reduce((a, x) => (lotCrop(x.lot) === c ? a + x.t * x.price : a), 0),
  );
  const stT = C4.map((c) =>
    s.lots.reduce((a, l, i) => (lotCrop(i) === c ? a + l.t : a), 0),
  );
  const stV = C4.map((c) =>
    s.lots.reduce((a, l, i) => (lotCrop(i) === c ? a + l.t * l.price : a), 0),
  );
  const price26 = (k: number[]) =>
    C4.map((c) =>
      HARVEST[c] ? (soldV[c] + stV[c] * k[c]) / HARVEST_X[c] : REF[c].p,
    );
  const opsHa = FIELDS.map((f, i) =>
    OP_CAT.map(
      (_, o) =>
        log.reduce((a, e) => (e.f === i && e.op === o ? a + e.sum : a), 0) /
        f.ha,
    ),
  );
  const rows26 = (pr: number[]) =>
    FIELDS.map((f, i) =>
      mk(i, crop26(i), f.hist[1][0], f.hist[2][1], pr[crop26(i)], opsHa[i]),
    );
  const rowsPlan = (k: number[]) =>
    FIELDS.map((_, i) =>
      planRow(i, s.plan[i], REF[s.plan[i]].p * k[s.plan[i]]),
    );
  const r26 = rows26(price26(ONE));
  const rPlan = rowsPlan(ONE);
  const tot26 = total(r26);
  const totPlan = total(rPlan);

  const soldSum = sum(soldV);
  const stockSum = sum(stV);

  // Картка поля
  const cur = open !== null ? r26[open] : null;
  const openField = (i: number) => {
    setOpen(i);
    setWy(r26[i].y);
    setWp(r26[i].price); // без округлення: інакше «Різниця з фактом» не нуль
  };

  // Склад
  const lotName = (i: number) =>
    `${t.crops[lotCrop(i)]} · ${t.cls[LOT_META[i][1]]}`;
  const sellT = Number(sf.t);
  const sellP = Number(sf.price);
  const lotT = s.lots[sf.lot].t;
  const canSell =
    sellT > 0 && sellT <= lotT && sellP > 0 && sf.buyer.trim() !== "";

  // Витрати
  const shown = log.filter(
    (e) =>
      (fField < 0 || e.f === fField) && (fCat < 0 || OP_CAT[e.op] === fCat),
  );

  // Ціни: склад і план за новими цінами
  const kNew = px.map((d) => 1 + d / 100);
  const r26New = rows26(price26(kNew));
  const tot26New = total(r26New);
  const totPlanNew = total(rowsPlan(kNew));
  const be26 = C4.map((c) =>
    HARVEST[c]
      ? r26.reduce(
          (a, r) => (r.crop === c ? a + r.cost * FIELDS[r.i].ha : a),
          0,
        ) / HARVEST[c]
      : 0,
  );

  // Огляд: усе з r26 і журналу витрат, суми округлені до віднімання
  const ovR = Math.round(tot26.revenue);
  const ovC = Math.round(tot26.cost);
  const ovP = ovR - ovC;
  const ovFields = r26
    .map((r) => {
      const ha = FIELDS[r.i].ha;
      const rev = Math.round(r.y * r.price * ha);
      const cost = Math.round(r.cost * ha);
      return { r, rev, cost, profit: rev - cost };
    })
    .sort((a, b) => b.profit - a.profit);
  const ovScale = Math.max(...ovFields.map((x) => Math.max(x.rev, x.cost)), 1);
  const ovLoss = ovFields.filter((x) => x.profit < 0);
  // Понад норму: фактичні витрати поля з журналу мінус норма культури (так само округлена, як у BASE_LOG)
  const ovOver = FIELDS.map(
    (f, i) =>
      Math.round(sum(opsHa[i]) * f.ha) -
      sum(OPS[crop26(i)].map((x) => Math.round(x * f.k * f.ha))),
  )
    .map((x, i) => ({ i, x }))
    .filter((o) => o.x > 0);
  const ovOverSum = sum(ovOver.map((o) => o.x));
  const ovOverN = `${ovOver.length} ${plural(ovOver.length, t.fieldsIn)}`;
  const ovCheap = s.lots
    .map((l, i) => ({ l, i }))
    .filter(({ l, i }) => l.t > 0 && l.price < be26[lotCrop(i)]);
  const ovStockT = sum(stT);
  const ovRot = rPlan.filter((r) => r.crop === 1 && r.prev === 1);
  const ovOps = OP_CAT.map((_, o) =>
    log.reduce((a, e) => (e.op === o ? a + e.sum : a), 0),
  )
    .map((x, o) => ({ o, x }))
    .sort((a, b) => b.x - a.x);
  const ovOpsSum = sum(ovOps.map((o) => o.x)) || 1;
  const sgn = (n: number) => `${Math.round(n) > 0 ? "+" : ""}${usd(n)}`;
  const nb = (x: string) => x.replace(/ /g, "\u00a0"); // суми у звіті не рвуться між рядками
  const ovAtt = [
    ...ovLoss.map((x) => ({
      k: `loss${x.r.i}`,
      red: true,
      go: () => openField(x.r.i),
      txt: t.attLoss(t.field(x.r.i + 1), usd(x.profit)),
    })),
    ...ovCheap.map(({ l, i }) => ({
      k: `cheap${i}`,
      red: true,
      go: () => setNav(2),
      txt: t.attCheap(lotName(i), usd(l.price), usd(be26[lotCrop(i)])),
    })),
    ...(ovOverSum > 0
      ? [
          {
            k: "over",
            red: false,
            go: () => setNav(3),
            txt: t.attOver(ovOverN, usd(ovOverSum)),
          },
        ]
      : []),
    ...(ovStockT > 0
      ? [
          {
            k: "stock",
            red: false,
            go: () => setNav(2),
            txt: t.attStock(tons(ovStockT), usd(stockSum)),
          },
        ]
      : []),
    ...ovRot.map((r) => ({
      k: `rot${r.i}`,
      red: false,
      go: () => setNav(4),
      txt: t.attRot(t.field(r.i + 1)),
    })),
  ];

  const muted = "text-[#585c65]";
  const panel = "rounded-[18px] border border-black/[0.05] bg-white p-5";
  const input = "h-11 rounded-[10px] border border-black/10 bg-white px-3";
  const btn =
    "h-11 rounded-[10px] bg-[#b45309] px-4 text-sm font-semibold text-white disabled:opacity-40";
  const btn2 =
    "h-11 rounded-[10px] border border-black/10 px-4 text-sm font-medium hover:border-black/30";
  const pl = (n: number) =>
    Math.round(n) < 0 ? "text-[#dc2626]" : "text-[#15803d]";
  const thumb = (c: number, w = "w-[60px] h-10") => (
    <span className={`relative block shrink-0 overflow-hidden rounded-lg ${w}`}>
      <Image
        src={`/demos/agro/${PHOTO[c]}.jpg`}
        alt=""
        fill
        sizes="60px"
        className="object-cover"
      />
    </span>
  );
  const stack = (cats: number[], cls: string) => {
    const all = sum(cats) || 1;
    return (
      <span
        className={`flex overflow-hidden rounded-full bg-[#f1efe9] ${cls}`}
        aria-hidden="true"
      >
        {cats.map((v, k) => (
          <i
            key={k}
            className="block h-full"
            style={{ width: `${(v / all) * 100}%`, background: CAT_COL[k] }}
          />
        ))}
      </span>
    );
  };
  const kpiCard = (
    [label, value, note]: [string, string, string?],
    cls = "",
  ) => (
    <div key={label} className={panel}>
      <p className={`text-xs ${muted}`}>{label}</p>
      <p
        className={`mt-1 text-xl font-semibold tabular-nums sm:text-[26px] ${cls}`}
      >
        {value}
      </p>
      {note && <p className={`mt-0.5 text-xs ${muted}`}>{note}</p>}
    </div>
  );

  return (
    <div className="min-h-svh bg-[#f7f6f2] text-[#16181d]">
      <div className="flex items-center gap-3 bg-[#16181d] px-4 py-2 text-sm text-[#d4d4d8] sm:px-7">
        <span>{t.demoBar}</span>
        <Link
          href="/cases"
          className="ml-auto inline-flex min-h-10 items-center underline-offset-4 hover:underline"
        >
          ← {t.site}
        </Link>
      </div>
      <header className="flex flex-wrap items-center gap-3 border-b border-black/[0.06] bg-white px-4 py-3 sm:px-7">
        <span className="flex items-center gap-2 font-semibold">
          <span className="size-7 rounded-lg bg-[#b45309]" aria-hidden="true" />
          {t.brand}
        </span>
        <nav
          aria-label={t.brand}
          className="grid w-full grid-cols-2 gap-1 sm:ml-6 sm:flex sm:w-auto"
        >
          {t.nav.map((x, i) => (
            <button
              key={x}
              type="button"
              aria-current={nav === i ? "page" : undefined}
              onClick={() => setNav(i)}
              className={`h-10 min-w-0 shrink-0 rounded-lg px-3.5 text-sm font-medium ${nav === i ? "bg-[#fef7ec] text-[#b45309]" : `${muted} hover:text-[#16181d]`}`}
            >
              {x}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto grid max-w-[1440px] gap-5 p-4 sm:p-7">
        {nav === 0 && (
          <>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">
                {t.title}
              </h1>
              <p className={`text-xs ${muted}`}>{t.sub(grp(TOTAL_HA, sep))}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {(
                [
                  [usd(ovR), t.ovRevSub(usd(soldSum), usd(stockSum)), ""],
                  [
                    usd(ovC),
                    t.ovCostSub(
                      `${grp(log.length, sep)} ${plural(log.length, t.entries)}`,
                    ),
                    "",
                  ],
                  [usd(ovP), t.ovProfitSub(usd(ovP / TOTAL_HA)), pl(ovP)],
                  [tons(ovStockT), t.ovStockSub(usd(stockSum)), ""],
                ] as const
              ).map(([val, note, cls], i) => (
                <div key={i} className={`${panel} min-w-0 p-4 sm:p-5`}>
                  <p className={`text-xs ${muted}`}>{t.ovKpi[i]}</p>
                  <p
                    className={`mt-1 text-lg font-semibold whitespace-nowrap tabular-nums sm:text-[26px] ${cls}`}
                  >
                    {val}
                  </p>
                  <p className={`mt-0.5 text-xs ${muted}`}>{note}</p>
                </div>
              ))}
            </div>
            <section className={panel} aria-label={t.barsTitle}>
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <h2 className="font-semibold">{t.barsTitle}</h2>
                  <p className={`text-xs ${muted}`}>{t.barsSub}</p>
                </div>
                <ul
                  className={`flex flex-wrap gap-x-4 gap-y-1 text-xs ${muted}`}
                >
                  <li className="flex items-center gap-1.5">
                    <i
                      aria-hidden="true"
                      className="inline-block size-2.5 rounded-[2px] bg-[#b45309]"
                    />
                    {t.legend[0]}
                  </li>
                  <li className="flex items-center gap-1.5">
                    <i
                      aria-hidden="true"
                      className="inline-block size-2.5 rounded-[2px] bg-[#57534e]"
                    />
                    {t.legend[1]}
                  </li>
                </ul>
              </div>
              <ul className="mt-3 grid grid-cols-1 gap-1">
                {ovFields.map(({ r, rev, cost, profit }) => (
                  <li key={r.i} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => openField(r.i)}
                      className={`group grid min-h-11 w-full min-w-0 gap-2 rounded-xl px-3 py-2.5 text-left ${profit < 0 ? "bg-[#fef2f2]" : "hover:bg-[#f7f6f2]"}`}
                    >
                      <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                        <span className="flex min-w-0 items-center gap-2.5">
                          {thumb(r.crop, "w-9 h-6")}
                          <span className="min-w-0 text-sm">
                            <b className="underline-offset-4 group-hover:underline">
                              {t.field(r.i + 1)} · {t.crops[r.crop]}
                            </b>{" "}
                            <span
                              className={`text-xs whitespace-nowrap ${muted}`}
                            >
                              · {FIELDS[r.i].ha} {t.ha}
                            </span>
                          </span>
                        </span>
                        <span className="flex flex-wrap items-baseline gap-x-3 text-[13px] tabular-nums">
                          <span className={`whitespace-nowrap ${muted}`}>
                            {t.legend[0]} {usd(rev)}
                          </span>
                          <span className={`whitespace-nowrap ${muted}`}>
                            {t.legend[1]} {usd(cost)}
                          </span>
                          <b className={`whitespace-nowrap ${pl(profit)}`}>
                            {sgn(profit)}
                          </b>
                        </span>
                      </span>
                      <span className="grid gap-1" aria-hidden="true">
                        <span className="block h-2 rounded-full bg-[#f1efe9]">
                          <span
                            className="block h-full rounded-full bg-[#b45309]"
                            style={{ width: `${(rev / ovScale) * 100}%` }}
                          />
                        </span>
                        <span className="block h-2 rounded-full bg-[#f1efe9]">
                          <span
                            className={`block h-full rounded-full ${profit < 0 ? "bg-[#dc2626]" : "bg-[#57534e]"}`}
                            style={{ width: `${(cost / ovScale) * 100}%` }}
                          />
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <section className={`${panel} min-w-0`} aria-label={t.attention}>
                <h2 className="font-semibold">{t.attention}</h2>
                {ovAtt.length ? (
                  <ul className="mt-3 grid grid-cols-1 gap-2">
                    {ovAtt.map((a) => (
                      <li key={a.k} className="min-w-0">
                        <button
                          type="button"
                          onClick={a.go}
                          className="flex min-h-11 w-full items-center gap-3 rounded-xl bg-[#f7f6f2] px-3.5 py-2.5 text-left text-[13px] font-medium hover:bg-[#efede6]"
                        >
                          <span
                            aria-hidden="true"
                            className={`size-2 shrink-0 rounded-full ${a.red ? "bg-[#dc2626]" : "bg-[#b45309]"}`}
                          />
                          <span className="min-w-0 flex-1">{a.txt}</span>
                          <span aria-hidden="true" className={muted}>
                            →
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-[#15803d]">{t.allClear}</p>
                )}
              </section>
              <section className={`${panel} min-w-0`} aria-label={t.catTitle}>
                <h2 className="font-semibold">{t.catTitle}</h2>
                <p className={`mt-1 text-xs ${muted}`}>
                  {t.structSub(usd(ovC))}
                </p>
                <span
                  className="mt-4 flex h-4 overflow-hidden rounded-full bg-[#f1efe9]"
                  role="img"
                  aria-label={ovOps
                    .map((o) => `${t.ops[o.o]} ${usd(o.x)}`)
                    .join(", ")}
                >
                  {ovOps.map((o) => (
                    <span
                      key={o.o}
                      className="h-full border-r border-white last:border-0"
                      style={{
                        width: `${(o.x / ovOpsSum) * 100}%`,
                        background: OP_COL[o.o],
                      }}
                    />
                  ))}
                </span>
                <ul className="mt-4 grid grid-cols-1 gap-2 text-[13px]">
                  {ovOps.map((o) => (
                    <li key={o.o} className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-[2px] border border-black/10"
                        style={{ background: OP_COL[o.o] }}
                      />
                      <span className="min-w-0 flex-1">{t.ops[o.o]}</span>
                      <b className="whitespace-nowrap tabular-nums">
                        {usd(o.x)}
                      </b>
                      <span
                        className={`w-9 shrink-0 text-right text-xs tabular-nums ${muted}`}
                      >
                        {Math.round((o.x / ovOpsSum) * 100)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className={`${panel} min-w-0`} aria-label={t.report}>
                <h2 className="font-semibold">{t.report}</h2>
                <p className={`mt-1 text-xs ${muted}`}>{t.reportSub}</p>
                <div className="mt-3 rounded-2xl rounded-bl-md bg-[#fef7ec] px-4 py-3 text-[13px] leading-relaxed">
                  <p className="font-semibold">{t.repHead}</p>
                  <p>{t.repProfit(nb(usd(ovP)), nb(usd(ovP / TOTAL_HA)))}</p>
                  <p>
                    {t.repSales(
                      nb(usd(soldSum)),
                      nb(tons(ovStockT)),
                      nb(usd(stockSum)),
                    )}
                  </p>
                  <p>
                    {t.repBest(
                      `${t.field(ovFields[0].r.i + 1)}, ${lc(ovFields[0].r.crop)}`,
                      nb(sgn(ovFields[0].profit)),
                    )}
                  </p>
                  <p>
                    {ovLoss.length
                      ? t.repLoss(
                          ovLoss
                            .map(
                              (x) =>
                                `${t.field(x.r.i + 1)} ${nb(usd(x.profit))}`,
                            )
                            .join(", "),
                        )
                      : t.repNoLoss}
                  </p>
                  {ovOverSum > 0 && (
                    <p>{t.repOver(nb(usd(ovOverSum)), ovOverN)}</p>
                  )}
                  <p className={`mt-1 text-right text-[11px] ${muted}`}>
                    08:00
                  </p>
                </div>
              </section>
            </div>
          </>
        )}

        {nav === 1 && (
          <>
            <div>
              <h1 className="text-lg font-semibold">{t.fieldsTitle}</h1>
              <p className={`text-sm ${muted}`}>{t.fieldsSub}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {r26.map((r) => (
                <button
                  key={r.i}
                  type="button"
                  onClick={() => openField(r.i)}
                  className={`${panel} grid content-start gap-3 p-0 text-left hover:border-black/20`}
                >
                  <span className="relative block aspect-[16/9] overflow-hidden rounded-t-[18px]">
                    <Image
                      src={`/demos/agro/${PHOTO[r.crop]}.jpg`}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 100vw, 420px"
                      className="object-cover"
                    />
                  </span>
                  <span className="grid gap-2 px-5 pb-5">
                    <span className="flex items-baseline justify-between gap-3">
                      <b>
                        {t.field(r.i + 1)} · {t.crops[r.crop]}
                      </b>
                      <span className={`text-xs ${muted}`}>
                        {FIELDS[r.i].ha} {t.ha}
                      </span>
                    </span>
                    {stack(r.cats, "h-2 w-full")}
                    <span className="grid grid-cols-3 gap-2 text-[13px]">
                      <span>
                        <span className={`block text-xs ${muted}`}>
                          {t.fKpi[0]}
                        </span>
                        {dec(r.y)} {t.tha}
                      </span>
                      <span>
                        <span className={`block text-xs ${muted}`}>
                          {t.fKpi[2]}
                        </span>
                        {usd(r.cost / r.y)}
                      </span>
                      <span>
                        <span className={`block text-xs ${muted}`}>
                          {t.fKpi[3]}
                        </span>
                        <b className={pl(r.profit)}>{usd(r.profit)}</b>
                      </span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {nav === 2 && (
          <>
            <div>
              <h1 className="text-lg font-semibold">{t.nav[2]}</h1>
              <p className={`text-sm ${muted}`}>{t.stSub}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {kpiCard([t.stKpi[0], money(soldSum)])}
              {kpiCard([t.stKpi[1], tons(sum(stT))])}
              {kpiCard([t.stKpi[2], money(stockSum)])}
            </div>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              <section
                className={`${panel} overflow-x-auto`}
                aria-label={t.stTitle}
              >
                <h2 className="font-semibold">{t.stTitle}</h2>
                <table className="mt-2 w-full text-[13px] sm:min-w-[420px]">
                  <thead>
                    <tr className={`text-xs ${muted}`}>
                      {t.stCols.map((c, i) => (
                        <th
                          key={c}
                          scope="col"
                          className={`border-b border-black/[0.06] py-2 font-medium ${i ? "text-right" : "text-left"}`}
                        >
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.lots.map((l, i) => (
                      <tr
                        key={i}
                        className="border-b border-black/[0.06] text-right last:border-0"
                      >
                        <td className="py-2 text-left">
                          <span className="flex items-center gap-3">
                            <span className="hidden sm:block">
                              {thumb(lotCrop(i), "w-11 h-8")}
                            </span>
                            <span>
                              <b className="block">{t.crops[lotCrop(i)]}</b>
                              <span className={`text-xs ${muted}`}>
                                {t.cls[LOT_META[i][1]]}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="pl-2 whitespace-nowrap tabular-nums">
                          {l.t > 0 ? (
                            tons(l.t)
                          ) : (
                            <span className={muted}>{t.soldOut}</span>
                          )}
                        </td>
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
                              if (v > 0 && v !== l.price)
                                save({
                                  ...s,
                                  lots: s.lots.map((x, j) =>
                                    j === i ? { ...x, price: v } : x,
                                  ),
                                });
                              else e.target.value = String(l.price);
                            }}
                            onKeyDown={(e) =>
                              e.key === "Enter" && e.currentTarget.blur()
                            }
                            className="h-10 w-16 rounded-[10px] border border-black/10 px-2 text-right tabular-nums sm:w-20"
                          />
                        </td>
                        <td className="pl-2 font-semibold whitespace-nowrap tabular-nums">
                          {money(l.t * l.price)}
                        </td>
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
                  save({
                    ...s,
                    lots: s.lots.map((l, i) =>
                      i === sf.lot ? { ...l, t: l.t - sellT } : l,
                    ),
                    sales: [
                      {
                        lot: sf.lot,
                        t: sellT,
                        price: sellP,
                        buyer: sf.buyer.trim(),
                        date: t.today,
                      },
                      ...s.sales,
                    ],
                  });
                  setSellMsg(t.sold(tons(sellT), money(sellT * sellP)));
                  setSf({ ...sf, t: "", buyer: "" });
                }}
              >
                <h2 className="font-semibold">{t.sell}</h2>
                <label className="grid gap-1 text-sm">
                  {t.lot}
                  <select
                    value={sf.lot}
                    onChange={(e) => {
                      const lot = Number(e.target.value);
                      setSf({ ...sf, lot, price: String(s.lots[lot].price) });
                    }}
                    className={input}
                  >
                    {s.lots.map((l, i) => (
                      <option key={i} value={i} disabled={l.t <= 0}>
                        {lotName(i)} · {tons(l.t)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1 text-sm">
                    {t.tons}
                    <input
                      type="number"
                      min={1}
                      max={lotT}
                      inputMode="numeric"
                      value={sf.t}
                      onChange={(e) => {
                        setSf({ ...sf, t: e.target.value });
                        setSellMsg("");
                      }}
                      aria-invalid={sellT > lotT}
                      className={`${input} min-w-0`}
                    />
                  </label>
                  <label className="grid gap-1 text-sm">
                    {t.price}
                    <input
                      type="number"
                      min={1}
                      inputMode="numeric"
                      value={sf.price}
                      onChange={(e) => setSf({ ...sf, price: e.target.value })}
                      className={`${input} min-w-0`}
                    />
                  </label>
                </div>
                {sellT > lotT && (
                  <p className="text-sm text-[#dc2626]">
                    {t.tooMuch(tons(lotT))}
                  </p>
                )}
                <label className="grid gap-1 text-sm">
                  {t.buyer}
                  <input
                    list="vrozhai-buyers"
                    value={sf.buyer}
                    onChange={(e) => setSf({ ...sf, buyer: e.target.value })}
                    className={input}
                  />
                </label>
                <datalist id="vrozhai-buyers">
                  {t.buyers.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
                {sellT > 0 && sellP > 0 && (
                  <p className={`text-sm ${muted}`}>
                    {tons(sellT)} × ${grp(sellP, sep)} ={" "}
                    <b className="text-[#16181d]">{usd(sellT * sellP)}</b>
                  </p>
                )}
                <button type="submit" disabled={!canSell} className={btn}>
                  {t.sellBtn}
                </button>
                <p role="status" className="text-sm font-medium text-[#15803d]">
                  {sellMsg}
                </p>
              </form>
            </div>
            <section
              className={`${panel} overflow-x-auto`}
              aria-label={t.salesTitle}
            >
              <h2 className="font-semibold">{t.salesTitle}</h2>
              <table className="mt-2 w-full text-[13px] sm:min-w-[560px]">
                <thead>
                  <tr className={`text-xs ${muted}`}>
                    {t.salesCols.map((c, i) => (
                      <th
                        key={c}
                        scope="col"
                        className={`border-b border-black/[0.06] py-2 font-medium ${i >= 2 && i <= 4 ? "text-right" : "text-left"} ${i === 0 || i === 3 || i === 5 ? "hidden sm:table-cell" : ""}`}
                      >
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.sales.map((x, i) => (
                    <tr
                      key={i}
                      className="border-b border-black/[0.06] last:border-0"
                    >
                      <td className={`hidden py-2.5 sm:table-cell ${muted}`}>
                        {x.date}
                      </td>
                      <td className="py-2.5">
                        {lotName(x.lot)}
                        <span className={`block text-xs sm:hidden ${muted}`}>
                          {x.date} · {x.buyer}
                        </span>
                      </td>
                      <td className="pl-2 text-right whitespace-nowrap tabular-nums">
                        {tons(x.t)}
                      </td>
                      <td className="hidden text-right tabular-nums sm:table-cell">
                        {usd(x.price)}
                      </td>
                      <td className="pl-2 text-right font-semibold whitespace-nowrap tabular-nums">
                        {money(x.t * x.price)}
                      </td>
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
            <div>
              <h1 className="text-lg font-semibold">{t.expTitle}</h1>
              <p className={`text-sm ${muted}`}>{t.expSub}</p>
            </div>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
              <section
                className={`${panel} grid min-w-0 content-start gap-3`}
                aria-label={t.expTitle}
              >
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label={t.fieldL}
                    value={fField}
                    onChange={(e) => {
                      setFField(Number(e.target.value));
                      setLimit(20);
                    }}
                    className={input}
                  >
                    <option value={-1}>{t.allFields}</option>
                    {FIELDS.map((_, i) => (
                      <option key={i} value={i}>
                        {t.field(i + 1)} · {t.crops[crop26(i)]}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={t.expCols[3]}
                    value={fCat}
                    onChange={(e) => {
                      setFCat(Number(e.target.value));
                      setLimit(20);
                    }}
                    className={`${input} max-w-full min-w-0`}
                  >
                    <option value={-1}>{t.allCats}</option>
                    {t.cats.map((c, k) => (
                      <option key={c} value={k}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <p className={`text-sm ${muted}`} aria-live="polite">
                  {t.expTotal(
                    shown.length,
                    money(sum(shown.map((e) => e.sum))),
                  )}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] sm:min-w-[440px]">
                    <thead>
                      <tr className={`text-left text-xs ${muted}`}>
                        {t.expCols.map((c, i) => (
                          <th
                            key={c}
                            scope="col"
                            className={`border-b border-black/[0.06] py-2 font-medium ${i === 4 ? "text-right" : ""} ${i === 3 ? "hidden md:table-cell" : i === 2 ? "hidden sm:table-cell" : ""}`}
                          >
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {shown.slice(0, limit).map((e, i) => (
                        <tr
                          key={i}
                          className="border-b border-black/[0.06] last:border-0"
                        >
                          <td className={`py-2.5 ${muted}`}>{e.date}</td>
                          <td className="py-2">
                            <span className="flex items-center gap-2">
                              <span className="hidden sm:block">
                                {thumb(crop26(e.f), "w-9 h-6")}
                              </span>
                              <span>
                                {t.field(e.f + 1)}
                                <span
                                  className={`block text-xs sm:hidden ${muted}`}
                                >
                                  {t.ops[e.op]}
                                </span>
                              </span>
                            </span>
                          </td>
                          <td className="hidden sm:table-cell">
                            {t.ops[e.op]}
                          </td>
                          <td className="hidden md:table-cell">
                            <span className="flex items-center gap-1.5">
                              <i
                                className="inline-block size-2.5 shrink-0 rounded-[2px]"
                                style={{ background: CAT_COL[OP_CAT[e.op]] }}
                              />
                              {t.cats[OP_CAT[e.op]]}
                            </span>
                          </td>
                          <td className="pl-2 text-right font-semibold whitespace-nowrap tabular-nums">
                            {usd(e.sum)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {shown.length > limit && (
                  <button
                    type="button"
                    onClick={() => setLimit(limit + 20)}
                    className={`justify-self-start ${btn2}`}
                  >
                    {t.more}
                  </button>
                )}
              </section>
              <form
                className={`${panel} grid content-start gap-3`}
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = Math.round(Number(ef.sum));
                  if (!(v > 0)) return;
                  save({
                    ...s,
                    exp: [
                      { f: ef.f, op: ef.op, sum: v, date: t.today },
                      ...s.exp,
                    ],
                  });
                  setExpMsg(t.added(usd(v), t.field(ef.f + 1)));
                  setEf({ ...ef, sum: "" });
                }}
              >
                <h2 className="font-semibold">{t.add}</h2>
                <label className="grid gap-1 text-sm">
                  {t.fieldL}
                  <select
                    value={ef.f}
                    onChange={(e) =>
                      setEf({ ...ef, f: Number(e.target.value) })
                    }
                    className={input}
                  >
                    {FIELDS.map((f, i) => (
                      <option key={i} value={i}>
                        {t.field(i + 1)} · {t.crops[crop26(i)]} · {f.ha} {t.ha}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-sm">
                  {t.opL}
                  <select
                    value={ef.op}
                    onChange={(e) =>
                      setEf({ ...ef, op: Number(e.target.value) })
                    }
                    className={input}
                  >
                    {t.ops.map((o, k) => (
                      <option key={o} value={k}>
                        {o}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-sm">
                  {t.sumL}
                  <input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={ef.sum}
                    onChange={(e) => {
                      setEf({ ...ef, sum: e.target.value });
                      setExpMsg("");
                    }}
                    className={input}
                  />
                </label>
                {Number(ef.sum) > 0 && (
                  <p className={`text-sm ${muted}`}>
                    +{usd(Number(ef.sum) / FIELDS[ef.f].ha)} {t.perHa}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={!(Number(ef.sum) > 0)}
                  className={btn}
                >
                  {t.addBtn}
                </button>
                <p role="status" className="text-sm font-medium text-[#15803d]">
                  {expMsg}
                </p>
              </form>
            </div>
          </>
        )}

        {nav === 4 && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-lg font-semibold">{t.pTitle}</h1>
                <p className={`max-w-2xl text-sm ${muted}`}>{t.pSub}</p>
              </div>
              {s.plan.some((c, i) => c !== PLAN0[i]) && (
                <button
                  type="button"
                  onClick={() => save({ ...s, plan: PLAN0 })}
                  className={btn2}
                >
                  {t.pReset}
                </button>
              )}
            </div>
            <div
              className="grid grid-cols-2 gap-3 lg:grid-cols-4"
              aria-live="polite"
            >
              {kpiCard([t.pKpi[0], money(totPlan.revenue)])}
              {kpiCard([t.pKpi[1], money(totPlan.cost)])}
              {kpiCard([t.pKpi[2], money(totPlan.profit)], pl(totPlan.profit))}
              {kpiCard(
                [
                  t.pKpi[3],
                  signed(totPlan.profit - tot26.profit),
                  `2026: ${money(tot26.profit)}`,
                ],
                pl(totPlan.profit - tot26.profit),
              )}
            </div>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
              <section className={panel} aria-label={t.pTitle}>
                <ul className="grid">
                  {rPlan.map((r) => {
                    const was = r26[r.i];
                    const diff = (r.profit - was.profit) * FIELDS[r.i].ha;
                    return (
                      <li
                        key={r.i}
                        className="grid gap-x-4 gap-y-2 border-b border-black/[0.06] py-3 text-[13px] last:border-0 md:grid-cols-[minmax(0,1fr)_170px_minmax(0,1fr)] md:items-center"
                      >
                        <span className="flex items-center gap-3">
                          {thumb(r.crop, "w-11 h-8")}
                          <span>
                            <b className="block">
                              {t.field(r.i + 1)} · {FIELDS[r.i].ha} {t.ha}
                            </b>
                            <span className={`text-xs ${muted}`}>
                              {t.was26}: {lc(was.crop)},{" "}
                              <span className={pl(was.profit)}>
                                {usd(was.profit)}
                              </span>
                              /{t.ha}
                            </span>
                          </span>
                        </span>
                        <select
                          aria-label={`${t.field(r.i + 1)}: ${t.crop27}`}
                          value={s.plan[r.i]}
                          onChange={(e) =>
                            save({
                              ...s,
                              plan: s.plan.map((c, j) =>
                                j === r.i ? Number(e.target.value) : c,
                              ),
                            })
                          }
                          className={`${input} h-10`}
                        >
                          {t.crops.map((c, k) => (
                            <option key={c} value={k}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <span className="flex items-baseline justify-between gap-3 md:justify-end">
                          <span className={muted}>
                            {dec(r.y)} {t.tha}
                          </span>
                          <b className={`tabular-nums ${pl(r.profit)}`}>
                            {usd(r.profit)}/{t.ha}
                          </b>
                          <span
                            className={`w-20 text-right text-xs tabular-nums ${pl(diff)}`}
                          >
                            {signed(diff)}
                          </span>
                        </span>
                        {r.crop === 1 && r.prev === 1 && (
                          <p className="rounded-r-xl border-l-[3px] border-[#dc2626] bg-[#fef2f2] px-3 py-2 md:col-span-3">
                            {t.rotWarn}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
              <section
                className={`${panel} h-fit overflow-x-auto`}
                aria-label={t.refTitle}
              >
                <h2 className="font-semibold">{t.refTitle}</h2>
                <table className="mt-2 w-full text-[13px]">
                  <thead>
                    <tr className={`text-xs ${muted}`}>
                      {t.refCols.map((c, i) => (
                        <th
                          key={c}
                          scope="col"
                          className={`border-b border-black/[0.06] py-2 font-medium ${i ? "text-right" : "text-left"}`}
                        >
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {REF.map((r, c) => (
                      <tr
                        key={c}
                        className="border-b border-black/[0.06] text-right last:border-0"
                      >
                        <td className="py-2.5 text-left font-medium">
                          {t.crops[c]}
                        </td>
                        <td className="tabular-nums">{dec(r.y)}</td>
                        <td className="tabular-nums">{usd(r.p)}</td>
                        <td className="tabular-nums">{usd(r.c)}</td>
                        <td
                          className={`font-semibold tabular-nums ${pl(r.y * r.p - r.c)}`}
                        >
                          {usd(r.y * r.p - r.c)}
                        </td>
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
              <div>
                <h1 className="text-lg font-semibold">{t.prTitle}</h1>
                <p className={`max-w-3xl text-sm ${muted}`}>{t.prSub}</p>
              </div>
              {px.some((d) => d !== 0) && (
                <button
                  type="button"
                  onClick={() => setPx(ONE.map(() => 0))}
                  className={btn2}
                >
                  {t.prReset}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3" aria-live="polite">
              {kpiCard(
                [
                  t.prRes[0],
                  money(tot26New.profit),
                  signed(tot26New.profit - tot26.profit),
                ],
                pl(tot26New.profit),
              )}
              {kpiCard(
                [
                  t.prRes[1],
                  money(totPlanNew.profit),
                  signed(totPlanNew.profit - totPlan.profit),
                ],
                pl(totPlanNew.profit),
              )}
            </div>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
              <section className={panel} aria-label={t.prTitle}>
                <ul className="grid">
                  {C4.map((c) => (
                    <li
                      key={c}
                      className="grid items-center gap-x-4 gap-y-1 border-b border-black/[0.06] py-3 text-[13px] last:border-0 md:grid-cols-[200px_minmax(0,1fr)_120px]"
                    >
                      <span className="flex items-center gap-3">
                        {thumb(c, "w-11 h-8")}
                        <span>
                          <b className="block">{t.crops[c]}</b>
                          <span className={`text-xs ${muted}`}>
                            {stT[c] > 0 ? t.prStock(tons(stT[c])) : " "}
                          </span>
                        </span>
                      </span>
                      <label className="grid">
                        <span className="sr-only">{t.crops[c]}, %</span>
                        <input
                          type="range"
                          min={-30}
                          max={30}
                          value={px[c]}
                          onChange={(e) =>
                            setPx(
                              px.map((d, k) =>
                                k === c ? Number(e.target.value) : d,
                              ),
                            )
                          }
                          className="h-11 min-w-0 accent-[#b45309]"
                        />
                        {be26[c] > 0 && (
                          <span className={`text-xs ${muted}`}>
                            {t.prBe(usd(be26[c]))}
                          </span>
                        )}
                      </label>
                      <span className="text-right tabular-nums">
                        <b className="block">
                          {usd(REF[c].p * kNew[c])}/{uk ? "т" : "t"}
                        </b>
                        <span
                          className={`text-xs ${px[c] > 0 ? "text-[#15803d]" : px[c] < 0 ? "text-[#dc2626]" : muted}`}
                        >
                          {px[c] > 0 ? "+" : px[c] < 0 ? "−" : ""}
                          {Math.abs(px[c])}%
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className={`${panel} h-fit`} aria-label={t.prCols[2]}>
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className={`text-xs ${muted}`}>
                      {t.prCols.map((c, i) => (
                        <th
                          key={c}
                          scope="col"
                          className={`border-b border-black/[0.06] py-2 font-medium ${i ? "text-right" : "text-left"}`}
                        >
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r26New.map((r) => (
                      <tr
                        key={r.i}
                        className="border-b border-black/[0.06] text-right last:border-0"
                      >
                        <td className="py-2 text-left">
                          {t.field(r.i + 1)}{" "}
                          <span className={muted}>· {lc(r.crop)}</span>
                        </td>
                        <td className={`tabular-nums ${pl(r26[r.i].profit)}`}>
                          {usd(r26[r.i].profit)}
                        </td>
                        <td
                          className={`font-semibold tabular-nums ${pl(r.profit)}`}
                        >
                          {usd(r.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
          </>
        )}
      </main>

      <footer
        className={`flex flex-wrap items-center gap-4 border-t border-black/10 px-4 py-5 text-sm sm:px-7 ${muted}`}
      >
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
          }}
          className="h-11 rounded-full border border-black/15 px-4 hover:border-black/40"
        >
          {t.reset}
        </button>
      </footer>

      {cur && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          onClick={() => setOpen(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            aria-label={`${t.card}: ${t.field(cur.i + 1)}`}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === "Escape" && setOpen(null)}
            className="flex h-full w-full max-w-lg flex-col overflow-y-auto bg-white"
          >
            <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-4">
              <div>
                <h2 className="font-semibold">
                  {t.field(cur.i + 1)} · {t.crops[cur.crop]} ·{" "}
                  {FIELDS[cur.i].ha} {t.ha}
                </h2>
                <p className={`text-xs ${muted}`}>
                  {t.season26} · {t.plan27(lc(s.plan[cur.i]))}
                </p>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setOpen(null)}
                className={`h-11 shrink-0 px-2 text-sm ${muted}`}
              >
                {t.close}
              </button>
            </div>
            <div className="grid gap-5 p-5 text-sm">
              <div className="relative aspect-video overflow-hidden rounded-xl">
                <Image
                  src={`/demos/agro/${PHOTO[cur.crop]}.jpg`}
                  alt={t.crops[cur.crop]}
                  fill
                  sizes="512px"
                  className="object-cover"
                />
              </div>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  `${dec(cur.y)} ${t.tha}`,
                  `${usd(cur.price)}/${uk ? "т" : "t"}`,
                  usd(cur.cost / cur.y),
                  usd(cur.profit),
                  money(cur.profit * FIELDS[cur.i].ha),
                ].map((v, k) => (
                  <div key={k}>
                    <dt className={`text-xs ${muted}`}>{t.fKpi[k]}</dt>
                    <dd
                      className={`font-semibold tabular-nums ${k >= 3 ? pl(cur.profit) : ""}`}
                    >
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
              <section aria-label={t.byCat}>
                <h3 className="font-semibold">{t.byCat}</h3>
                <div className="mt-2">{stack(cur.cats, "h-2.5 w-full")}</div>
                <dl className="mt-3 grid gap-1.5">
                  {cur.cats.map((v, k) => (
                    <div key={k} className="flex justify-between gap-3">
                      <dt className="flex items-center gap-2">
                        <i
                          className="inline-block size-2.5 shrink-0 rounded-[2px]"
                          style={{ background: CAT_COL[k] }}
                        />
                        {t.cats[k]}
                      </dt>
                      <dd className="shrink-0 tabular-nums">
                        {usd(v)}{" "}
                        <span className={muted}>
                          {t.perHa} · {money(v * FIELDS[cur.i].ha)}
                        </span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
              <section aria-label={t.byOp}>
                <h3 className="font-semibold">{t.byOp}</h3>
                <dl className="mt-2 grid gap-1.5">
                  {opsHa[cur.i].map(
                    (v, o) =>
                      v > 0 && (
                        <div key={o} className="flex justify-between gap-3">
                          <dt className={muted}>{t.ops[o]}</dt>
                          <dd className="shrink-0 tabular-nums">
                            {usd(v)}{" "}
                            <span className={muted}>
                              · {money(v * FIELDS[cur.i].ha)}
                            </span>
                          </dd>
                        </div>
                      ),
                  )}
                  <div className="flex justify-between gap-3 border-t border-black/[0.06] pt-1.5 font-semibold">
                    <dt>{t.costTotal}</dt>
                    <dd className="tabular-nums">
                      {usd(cur.cost)} {t.perHa}
                    </dd>
                  </div>
                </dl>
              </section>
              <section aria-label={t.yieldHist}>
                <h3 className="font-semibold">{t.yieldHist}</h3>
                <ul className="mt-2 grid gap-2">
                  {FIELDS[cur.i].hist.map(([c, y], k) => (
                    <li
                      key={k}
                      className="grid grid-cols-[110px_minmax(0,1fr)_64px] items-center gap-3"
                    >
                      <span>
                        {2024 + k} <span className={muted}>· {lc(c)}</span>
                      </span>
                      <span className="block h-2 rounded-full bg-[#f1efe9]">
                        <span
                          className={`block h-full rounded-full ${y < REF[c].y * 0.75 ? "bg-[#dc2626]" : "bg-[#b45309]"}`}
                          style={{
                            width: `${Math.min(100, (y / (REF[c].y * 1.3)) * 100)}%`,
                          }}
                        />
                      </span>
                      <span className="text-right tabular-nums">{dec(y)}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section
                aria-label={t.whatIf}
                className="rounded-xl bg-[#f7f6f2] p-4"
              >
                <h3 className="font-semibold">{t.whatIf}</h3>
                <p className={`text-xs ${muted}`}>{t.whatIfSub}</p>
                <label className="mt-3 grid gap-1">
                  <span className="flex justify-between">
                    {t.wYield}
                    <b className="tabular-nums">{dec(wy)}</b>
                  </span>
                  <input
                    type="range"
                    min={Math.round(cur.y * 4) / 10}
                    max={
                      Math.round(
                        Math.max(cur.y * 1.6, REF[cur.crop].y * 1.3) * 10,
                      ) / 10
                    }
                    step={0.1}
                    value={wy}
                    onChange={(e) => setWy(Number(e.target.value))}
                    className="h-10 accent-[#b45309]"
                  />
                </label>
                <label className="grid gap-1">
                  <span className="flex justify-between">
                    {t.wPrice}
                    <b className="tabular-nums">{usd(wp)}</b>
                  </span>
                  <input
                    type="range"
                    min={Math.round(cur.price * 0.7)}
                    max={Math.round(cur.price * 1.3)}
                    step={1}
                    value={wp}
                    onChange={(e) => setWp(Number(e.target.value))}
                    className="h-10 accent-[#b45309]"
                  />
                </label>
                <dl className="mt-2 grid grid-cols-3 gap-2" aria-live="polite">
                  {[
                    usd(wy * wp - cur.cost),
                    money((wy * wp - cur.cost) * FIELDS[cur.i].ha),
                    signed(
                      (wy * wp - cur.cost - cur.profit) * FIELDS[cur.i].ha,
                    ),
                  ].map((v, k) => (
                    <div key={k}>
                      <dt className={`text-xs ${muted}`}>{t.wRes[k]}</dt>
                      <dd
                        className={`font-semibold tabular-nums ${pl(k === 2 ? wy * wp - cur.cost - cur.profit : wy * wp - cur.cost)}`}
                      >
                        {v}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className={`mt-2 text-xs ${muted}`}>
                  {t.breakEven(dec(cur.cost / wp), usd(cur.cost / wy))}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setWy(cur.y);
                    setWp(cur.price);
                  }}
                  className={`mt-3 bg-white ${btn2}`}
                >
                  {t.wReset}
                </button>
              </section>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
