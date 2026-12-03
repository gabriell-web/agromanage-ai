"use strict";

const EXPENSES_KEY = "agromanage.expenses.v1";
const MOVEMENTS_KEY = "agromanage.movements.v2";
const SHARE_RULE_KEY = "agromanage.shares.v1";
const FIELDS_KEY = "agromanage.fields.v1";
const SESSION_KEY = "agromanage.demo-session.v1";
const EXAMPLE_FIELD = { id: "milho-demo-20261204", name: "Plantio de milho", crop: "Milho", city: "" };
const LEGACY_EXAMPLE_FIELD = { id: "milho-demo", name: "Plantio de milho (registros anteriores)", crop: "Milho", city: "" };
const MAX_TOTAL_CENTS = 99_999_999_999;
const FULL_SHARE = 10_000;
const DEMO_ORIGIN = "Cenário fictício da orientação";
const TEST_ORIGIN = "Lançamento de teste neste navegador";
const LEGACY_ORIGIN = "Registro da versão anterior";
const MOVEMENT_TYPES = { despesa: "Despesa", receita: "Receita" };
const DEFAULT_CATEGORIES = {
  receita: ["Venda"],
  despesa: ["Insumos", "Sementes", "Fertilizantes", "Mão de obra", "Maquinário", "Transporte", "Irrigação", "Energia elétrica", "Água"],
};
const OTHER_CATEGORY = "nova-categoria";
const customCategories = new Map();
const DEMO_MOVEMENTS = [
  ["M001", "2026-11-23", "despesa", "Sementes", "Compra de sementes", 12000],
  ["M002", "2026-11-25", "despesa", "Transporte", "Transporte de insumos", 8000],
  ["M003", "2026-11-27", "despesa", "Insumos", "Compra de insumos", 5000],
  ["M004", "2026-11-30", "receita", "Venda", "Venda da produção", 65000],
].map(([id, date, type, category, description, amountCents]) => ({
  id, date, type, category, description, amountCents, origin: DEMO_ORIGIN, revisions: [],
}));
const DEMO_SHARES = [
  { id: "demo-a", name: "Pessoa A", basisPoints: 6000 },
  { id: "demo-b", name: "Pessoa B", basisPoints: 4000 },
];
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const decimal = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const screens = {
  login: document.querySelector("#login-screen"),
  fields: document.querySelector("#fields-screen"),
  activity: document.querySelector("#activity-screen"),
};
const viewButtons = [...document.querySelectorAll("[data-view]")];
const fieldList = document.querySelector("#fields");
const fieldFeedback = document.querySelector("#field-feedback");
const fieldTitle = document.querySelector("#field-title");
const fieldDialog = document.querySelector("#field-dialog");
const fieldForm = document.querySelector("#field-form");
const fieldName = fieldForm.elements.fieldName;
const addFieldButton = document.querySelector("#add-field");

const form = document.querySelector("#movement-form");
const dialog = document.querySelector("#movement-dialog");
const addButton = document.querySelector("#add-movement");
const saveButton = document.querySelector("#save");
const list = document.querySelector("#movements");
const feedback = document.querySelector("#feedback");
const warning = document.querySelector("#storage-warning");
const description = form.elements.description;
const amount = form.elements.amount;
const date = form.elements.date;
const movementType = form.elements.type;
const category = form.elements.category;
const newCategory = form.elements.newCategory;
const periodForm = document.querySelector("#period-form");
const periodError = document.querySelector("#period-error");
const customPeriod = document.querySelector("#custom-period");
const shareForm = document.querySelector("#share-form");
const people = document.querySelector("#share-people");
const shareError = document.querySelector("#share-error");
const shareResult = document.querySelector("#share-result");
const shareValues = document.querySelector("#share-values");

let storageAvailable = true;
let fields = loadFields();
let activeField = null;
let movements = [];
const movementCache = new Map();
const shareCache = new Map();
let editingMovement = null;
let focusAfterClose = addButton;
let period = { start: "", end: "" };
let confirmedShares = null;

function today(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function isValidDate(value) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

// Representar dinheiro em centavos evita erros de soma com casas decimais.
function parseAmount(value) {
  const input = value.trim().replace(/^R\$\s*/i, "");
  const grouped = /^\d{1,3}(?:\.\d{3})+(?:,\d{0,2})?$/.test(input);
  const plain = /^(?:\d+(?:,\d{0,2}|\.\d{1,2})?|[.,]\d{1,2})$/.test(input);
  if (!grouped && !plain) return null;

  const normalized = grouped ? input.replaceAll(".", "") : input;
  const [whole, fraction = ""] = normalized.replace(",", ".").split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function formatAmountEntry(value, caret, typedDecimalPoint) {
  // Alguns teclados de celular oferecem um ponto como separador decimal.
  if (typedDecimalPoint && !value.includes(",")) {
    value = value.slice(0, caret - 1) + "," + value.slice(caret);
  }
  if (!/^[\d.]*(?:,\d*)?$/.test(value)) return { value, caret };

  const ungrouped = value.replaceAll(".", "");
  const [whole, fraction] = ungrouped.split(",");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const formatted = fraction === undefined ? grouped : (grouped || "0") + "," + fraction;
  let remaining = value.slice(0, caret).replaceAll(".", "").length;
  if (!whole && fraction !== undefined) remaining += 1;
  let position = 0;
  while (remaining > 0 && position < formatted.length) {
    if (formatted[position] !== ".") remaining -= 1;
    position += 1;
  }
  return { value: formatted, caret: position };
}

function validAmountAndDate(item) {
  return item && typeof item.description === "string"
    && item.description.length <= 100 && Number.isSafeInteger(item.amountCents)
    && item.amountCents > 0 && item.amountCents <= MAX_TOTAL_CENTS
    && typeof item.date === "string" && isValidDate(item.date);
}

function validId(item) {
  return item && typeof item.id === "string" && item.id.length > 0;
}

function isValidExpense(item) {
  return validId(item) && validAmountAndDate(item);
}

function isMovementDetail(item) {
  return validAmountAndDate(item) && Object.hasOwn(MOVEMENT_TYPES, item.type)
    && typeof item.category === "string" && item.category.trim().length > 0 && item.category.length <= 50;
}

function isValidMovement(item) {
  return validId(item) && isMovementDetail(item) && typeof item.origin === "string"
    && Array.isArray(item.revisions) && item.revisions.every(revision => isMovementDetail(revision)
      && typeof revision.changedAt === "string" && Number.isFinite(Date.parse(revision.changedAt)));
}

function isValidShare(item) {
  return validId(item) && typeof item.name === "string" && item.name.trim().length > 0 && item.name.length <= 40
    && Number.isInteger(item.basisPoints) && item.basisPoints >= 0 && item.basisPoints <= FULL_SHARE;
}

function shareTotal(shares) {
  return shares.reduce((sum, share) => sum + share.basisPoints, 0);
}

function uniqueNames(shares) {
  return new Set(shares.map(share => share.name.trim().toLocaleLowerCase("pt-BR"))).size === shares.length;
}

function isValidField(item) {
  return item && typeof item.id === "string" && item.id.length > 0
    && typeof item.name === "string" && item.name.trim().length > 0 && item.name.length <= 80
    && typeof item.crop === "string" && item.crop.length <= 80
    && typeof item.city === "string" && item.city.length <= 80
    && (item.description === undefined || (typeof item.description === "string" && item.description.length <= 100));
}

function loadRecords(key, fallback, isValid, validList = () => true) {
  try {
    const saved = localStorage.getItem(key);
    if (saved !== null) {
      const records = JSON.parse(saved);
      if (!Array.isArray(records) || !records.every(isValid)
          || new Set(records.map(item => item.id)).size !== records.length
          || !validList(records)) {
        throw new Error("Formato de dados incompatível.");
      }
      return records;
    }
  } catch {
    storageAvailable = false;
    warning.textContent = "Os registros salvos estão indisponíveis. Nesta sessão, as alterações duram até fechar a página.";
  }
  return fallback;
}

function keyFor(base, field) {
  return base + "." + field.id;
}

function validRegisterTotal(records) {
  return records.reduce((sum, item) => sum + item.amountCents, 0) <= MAX_TOTAL_CENTS;
}

function loadFields() {
  const saved = loadRecords(FIELDS_KEY, [], isValidField);
  const fields = saved.filter(field => field.id !== EXAMPLE_FIELD.id && field.id !== LEGACY_EXAMPLE_FIELD.id);
  const hasPreviousField = saved.some(field => field.id === LEGACY_EXAMPLE_FIELD.id);
  if (hasPreviousField || loadRecords(EXPENSES_KEY, null, isValidExpense, validRegisterTotal) !== null) {
    fields.unshift(LEGACY_EXAMPLE_FIELD);
  }
  return [EXAMPLE_FIELD, ...fields];
}

function loadMovements(field) {
  const saved = loadRecords(keyFor(MOVEMENTS_KEY, field), null, isValidMovement, validRegisterTotal);
  if (saved) return saved;

  // A primeira versão usava uma chave sem o ID para a roça de exemplo.
  const legacyKey = field.id === LEGACY_EXAMPLE_FIELD.id ? EXPENSES_KEY : keyFor(EXPENSES_KEY, field);
  const legacy = loadRecords(legacyKey, null, isValidExpense, validRegisterTotal);
  if (legacy) {
    return legacy.map(item => ({ ...item, type: "despesa", category: "Sem categoria", origin: LEGACY_ORIGIN, revisions: [] }));
  }
  return field.id === EXAMPLE_FIELD.id ? DEMO_MOVEMENTS : [];
}

function loadShareRule(field) {
  const example = field.id === EXAMPLE_FIELD.id ? DEMO_SHARES : null;
  return loadRecords(keyFor(SHARE_RULE_KEY, field), example, isValidShare,
    shares => shares.length >= 2 && uniqueNames(shares) && shareTotal(shares) === FULL_SHARE);
}

function persist(key, records) {
  if (!storageAvailable) return;
  try {
    localStorage.setItem(key, JSON.stringify(records));
  } catch {
    storageAvailable = false;
    warning.textContent = "O navegador não conseguiu salvar os registros. As alterações duram até fechar a página.";
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatDate(value) {
  return value.split("-").reverse().join("/");
}

function movementRow(item) {
  const row = element("li", "expense");
  const title = item.description || item.category;
  const details = element("div", "movement-details");
  const time = element("time", "expense-date", formatDate(item.date));
  time.dateTime = item.date;
  details.append(
    element("p", "expense-description", title),
    element("p", "movement-meta", item.description ? MOVEMENT_TYPES[item.type] + " · " + item.category : MOVEMENT_TYPES[item.type]),
    time,
    element("p", "movement-meta", item.origin),
  );

  const actions = element("div", "expense-actions");
  const edit = element("button", "button button-edit", "Editar");
  edit.type = "button";
  edit.dataset.movementId = item.id;
  edit.setAttribute("aria-label", "Editar lançamento: " + title);
  edit.addEventListener("click", () => openForm(item, edit));
  actions.append(element("span", "expense-amount amount-" + item.type, brl.format(item.amountCents / 100)), edit);
  row.append(details, actions);

  if (item.revisions.length > 0) {
    const history = element("details", "movement-history");
    history.append(element("summary", "history-toggle", "Histórico de correções (" + item.revisions.length + ")"));
    const versions = element("ol", "history-list");
    for (const previous of [...item.revisions].reverse()) {
      const changed = new Date(previous.changedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
      const record = `${changed} — antes: ${previous.description ? previous.description + ", " : ""}${MOVEMENT_TYPES[previous.type].toLowerCase()}, `
        + `${previous.category}, ${formatDate(previous.date)}, ${brl.format(previous.amountCents / 100)}`;
      versions.append(element("li", "history-entry", record));
    }
    history.append(versions);
    row.append(history);
  }
  return row;
}

function inPeriod(item) {
  return (!period.start || item.date >= period.start) && (!period.end || item.date <= period.end);
}

function summarize(records) {
  let income = 0;
  let expense = 0;
  for (const item of records) {
    if (item.type === "receita") income += item.amountCents;
    else expense += item.amountCents;
  }
  return { income, expense, result: income - expense };
}

function periodText() {
  if (period.start && period.end) return `De ${formatDate(period.start)} até ${formatDate(period.end)}`;
  if (period.start) return `A partir de ${formatDate(period.start)}`;
  if (period.end) return `Até ${formatDate(period.end)}`;
  return "Todos os lançamentos";
}

function renderActivity() {
  const filtered = movements.filter(inPeriod);
  const { income, expense, result } = summarize(filtered);
  const largest = Math.max(income, expense, 1);
  const origins = [...new Set(filtered.map(item => item.origin))];
  document.querySelector("#period-note").textContent = periodText();
  document.querySelector("#total").textContent = brl.format(result / 100);
  document.querySelector("#income-total").textContent = brl.format(income / 100);
  document.querySelector("#expense-total").textContent = brl.format(expense / 100);
  document.querySelector("#income-bar").style.width = (income / largest * 100) + "%";
  document.querySelector("#expense-bar").style.width = (expense / largest * 100) + "%";
  document.querySelector("#summary-source").textContent = origins.length ? "Origem dos dados: " + origins.join(" e ") + "." : "Nenhum lançamento nesse período.";
  document.querySelector("#empty").hidden = filtered.length > 0;
  const ordered = filtered.reverse().sort((a, b) => b.date.localeCompare(a.date));
  list.replaceChildren(...ordered.map(movementRow));
  renderShareResult(result);
}

function showView(view) {
  for (const button of viewButtons) {
    const selected = button.dataset.view === view;
    button.setAttribute("aria-pressed", String(selected));
    document.getElementById(button.getAttribute("aria-controls")).hidden = !selected;
  }
}

function fieldError(input, message = "") {
  const note = document.querySelector("#" + input.id + "-error");
  note.textContent = message;
  note.hidden = !message;
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}

function categoryKey(type) {
  return "agromanage.categories.v1." + type;
}

function savedCategories(type) {
  if (storageAvailable) {
    const saved = loadRecords(categoryKey(type), null, item => validId(item) && item.id.trim().length > 0 && item.id.length <= 50);
    if (saved) return saved;
  }
  return customCategories.get(type) ?? [];
}

function categoryNames(type, previous) {
  return [...new Set([...DEFAULT_CATEGORIES[type], ...savedCategories(type).map(item => item.id), ...(previous ? [previous] : [])])];
}

function updateNewCategory() {
  const isNew = category.value === OTHER_CATEGORY;
  document.querySelector("#new-category-field").hidden = !isNew;
  newCategory.disabled = !isNew;
  newCategory.required = isNew;
  fieldError(newCategory);
}

function configureCategories(previous) {
  const type = movementType.value;
  const names = categoryNames(type, previous);
  category.replaceChildren(
    new Option("Escolher categoria", ""),
    ...names.map(name => new Option(name, "categoria:" + name)),
    new Option("Outra (criar categoria)", OTHER_CATEGORY),
  );
  category.value = previous ? "categoria:" + previous : type === "receita" ? "categoria:Venda" : "";
  newCategory.value = "";
  fieldError(category);
  updateNewCategory();
  document.querySelector('label[for="description"]').textContent = type === "receita" ? "O que vendeu? (opcional)" : "Descrição (opcional)";
  description.placeholder = type === "receita" ? (activeField.crop ? "Ex.: " + activeField.crop : "Ex.: Feijão") : "Ex.: Adubo";
}

movementType.addEventListener("change", () => configureCategories());
category.addEventListener("change", () => {
  fieldError(category);
  updateNewCategory();
});

function openForm(item, trigger) {
  editingMovement = item;
  focusAfterClose = trigger;
  feedback.textContent = "";
  form.reset();
  for (const input of [category, newCategory, amount, date]) fieldError(input);

  document.querySelector("#dialog-title").textContent = item ? "Editar lançamento" : "Registrar lançamento";
  document.querySelector("#movement-field").textContent = activeField.name;
  saveButton.textContent = item ? "Salvar correção" : "Salvar lançamento";
  movementType.value = item?.type ?? "despesa";
  configureCategories(item?.category);
  description.value = item?.description ?? "";
  amount.value = item ? decimal.format(item.amountCents / 100) : "";
  date.value = item?.date ?? today();
  dialog.showModal();
  movementType.focus();
}

addButton.addEventListener("click", () => openForm(null, addButton));
document.querySelector("#cancel").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => {
  (focusAfterClose.isConnected ? focusAfterClose : addButton).focus();
});

for (const input of [newCategory, amount, date]) {
  input.addEventListener("input", () => fieldError(input));
}

amount.addEventListener("input", event => {
  if (event.isComposing) return;
  if (event.inputType === "insertFromPaste" || event.data?.length > 1) {
    const cents = parseAmount(amount.value);
    if (cents !== null) amount.value = decimal.format(cents / 100);
    return;
  }
  const formatted = formatAmountEntry(amount.value, amount.selectionStart, event.data === ".");
  if (formatted.value !== amount.value) {
    amount.value = formatted.value;
    amount.setSelectionRange(formatted.caret, formatted.caret);
  }
});

amount.addEventListener("blur", () => {
  const cents = parseAmount(amount.value);
  if (cents !== null) amount.value = decimal.format(cents / 100);
});

function movementDetails(item) {
  return { type: item.type, category: item.category, description: item.description, amountCents: item.amountCents, date: item.date };
}

function sameDetails(before, after) {
  return Object.entries(movementDetails(before)).every(([key, value]) => value === after[key]);
}

function saveMovement(field, detail, previous, createCategory) {
  if (!dialog.open || activeField?.id !== field.id) return;
  const current = storageAvailable ? loadMovements(field) : movements;
  const matching = previous && current.find(item => item.id === previous.id);
  if (previous && (!matching || matching.revisions.length !== previous.revisions.length || !sameDetails(matching, previous))) {
    movements = current;
    movementCache.set(field.id, current);
    renderActivity();
    dialog.close();
    feedback.textContent = "Esse lançamento mudou em outra aba. Abra a versão atual para corrigir.";
    return;
  }
  const normalize = name => name.normalize("NFC").toLocaleLowerCase("pt-BR");
  const known = createCategory && categoryNames(detail.type, previous?.type === detail.type ? previous.category : undefined)
    .find(name => normalize(name) === normalize(detail.category));
  if (known) detail.category = known;
  if (matching && sameDetails(matching, detail)) {
    dialog.close();
    feedback.textContent = "Os valores continuam iguais.";
    return;
  }

  const record = {
    ...detail,
    id: matching?.id ?? makeId(),
    origin: matching?.origin ?? TEST_ORIGIN,
    revisions: matching ? [...matching.revisions, { ...movementDetails(matching), changedAt: new Date().toISOString() }] : [],
  };
  const next = matching ? current.map(item => item.id === matching.id ? record : item) : [...current, record];
  if (!validRegisterTotal(next)) {
    fieldError(amount, "Esse valor faz os lançamentos da roça passarem do limite de cálculo.");
    amount.focus();
    return;
  }
  persist(keyFor(MOVEMENTS_KEY, field), next);
  if (createCategory && !known) {
    const categories = [...savedCategories(detail.type), { id: detail.category }];
    customCategories.set(detail.type, categories);
    persist(categoryKey(detail.type), categories);
  }
  movements = next;
  movementCache.set(field.id, next);
  showView("movements");
  renderActivity();
  focusAfterClose = matching
    ? [...list.querySelectorAll(".button-edit")].find(button => button.dataset.movementId === record.id) ?? addButton
    : addButton;
  dialog.close();
  const action = matching ? "Correção salva no histórico" : "Lançamento registrado";
  const periodNotice = inPeriod(record) ? "" : " A data está fora do período filtrado.";
  feedback.textContent = (storageAvailable ? action + "." : action + " nesta sessão.") + periodNotice;
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (saveButton.disabled) return;
  const enteredDescription = description.value.trim();
  const createCategory = category.value === OTHER_CATEGORY;
  const enteredCategory = createCategory ? newCategory.value.trim() : category.value.slice("categoria:".length);
  const cents = parseAmount(amount.value);
  const validDate = isValidDate(date.value);
  fieldError(category, category.value ? "" : "Escolha uma categoria.");
  fieldError(newCategory, createCategory && !enteredCategory ? "Informe o nome da nova categoria." : "");
  fieldError(amount, cents === null ? "Informe um valor maior que zero, como 20,50." : "");
  fieldError(date, validDate ? "" : "Informe uma data válida.");

  const invalid = form.querySelector('[aria-invalid="true"]');
  if (invalid) {
    invalid.focus();
    return;
  }

  const field = activeField;
  const previous = editingMovement;
  const detail = { type: movementType.value, category: enteredCategory, description: enteredDescription, amountCents: cents, date: date.value };
  const save = () => saveMovement(field, detail, previous, createCategory);
  saveButton.disabled = true;
  try {
    // Em origens compatíveis, duas abas não gravam a mesma roça ao mesmo tempo.
    if (location.protocol !== "file:" && navigator.locks && storageAvailable) {
      await navigator.locks.request(MOVEMENTS_KEY, save);
    } else {
      save();
    }
  } finally {
    saveButton.disabled = false;
  }
});

for (const button of viewButtons) {
  button.addEventListener("click", () => showView(button.dataset.view));
}

function setPeriodMessage(message = "") {
  periodError.textContent = message;
  periodError.hidden = !message;
}

function quickPeriod(choice, now = new Date()) {
  if (choice === "today") return { start: today(now), end: today(now) };
  if (choice === "week") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return { start: today(start), end: today(end) };
  }
  if (choice === "month") {
    return {
      start: today(new Date(now.getFullYear(), now.getMonth(), 1)),
      end: today(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
    };
  }
  return { start: "", end: "" };
}

function clearPeriod() {
  periodForm.reset();
  customPeriod.hidden = true;
  period = quickPeriod("all");
  setPeriodMessage();
}

periodForm.elements.choice.addEventListener("change", () => {
  const choice = periodForm.elements.choice.value;
  const isCustom = choice === "custom";
  customPeriod.hidden = !isCustom;
  setPeriodMessage();
  if (isCustom) {
    periodForm.elements.start.value = period.start;
    periodForm.elements.end.value = period.end;
    periodForm.elements.start.focus();
    return;
  }
  period = quickPeriod(choice);
  feedback.textContent = "";
  renderActivity();
});

periodForm.addEventListener("submit", event => {
  event.preventDefault();
  if (periodForm.elements.choice.value !== "custom") return;
  const { start, end } = periodForm.elements;
  const invalid = [start, end].find(input => input.validity.badInput || (input.value && !isValidDate(input.value)));
  if (invalid || (start.value && end.value && start.value > end.value)) {
    setPeriodMessage(invalid ? "Informe datas válidas para filtrar." : "A data final precisa ser igual ou posterior à data inicial.");
    (invalid ?? end).focus();
    return;
  }
  setPeriodMessage();
  period = { start: start.value, end: end.value };
  feedback.textContent = "";
  renderActivity();
});

function shareMessage(message = "") {
  shareError.textContent = message;
  shareError.hidden = !message;
}

function percentToBasisPoints(value) {
  const text = value.trim().replace(",", ".");
  if (!/^(?:\d{1,3}(?:\.\d{1,2})?|\.\d{1,2})$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const points = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return points <= FULL_SHARE ? points : null;
}

function formatPercentage(points) {
  return (points / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

function participantField(id, labelText, value, className, maxLength) {
  const field = element("div", "field");
  const label = element("label", "", labelText);
  label.htmlFor = id;
  const input = element("input", className);
  input.id = id;
  input.value = value;
  input.maxLength = maxLength;
  input.required = true;
  field.append(label, input);
  return field;
}

function addPerson(share = { id: makeId(), name: "", basisPoints: null }) {
  const row = element("div", "participant-row");
  row.dataset.personId = share.id;
  const name = participantField("person-" + share.id, "Participante", share.name, "participant-name", 40);
  const percentage = share.basisPoints === null ? "" : formatPercentage(share.basisPoints);
  const percent = participantField("percent-" + share.id, "Percentual (%)", percentage, "participant-percent", 6);
  percent.querySelector("input").inputMode = "decimal";
  const remove = element("button", "button button-clear remove-person", "Remover");
  remove.type = "button";
  remove.addEventListener("click", () => {
    row.remove();
    refreshPeople();
    invalidateShare();
    document.querySelector("#add-person").focus();
  });
  row.append(name, percent, remove);
  people.append(row);
  return name.querySelector("input");
}

function refreshPeople() {
  const rows = [...people.children];
  rows.forEach((row, index) => {
    const name = row.querySelector("label");
    name.textContent = "Participante " + (index + 1);
    const remove = row.querySelector("button");
    remove.hidden = rows.length <= 2;
    remove.setAttribute("aria-label", "Remover participante " + (index + 1));
  });
}

function resetShareForm(rule) {
  confirmedShares = null;
  people.replaceChildren();
  if (rule) {
    for (const share of rule) addPerson(share);
  } else {
    addPerson();
    addPerson();
  }
  refreshPeople();
  shareMessage();
}

function invalidateShare() {
  confirmedShares = null;
  shareResult.hidden = true;
  shareMessage();
  for (const input of people.querySelectorAll('[aria-invalid="true"]')) input.removeAttribute("aria-invalid");
}

function divideResult(total, shares) {
  const portions = shares.map(share => {
    const product = total * share.basisPoints;
    return { ...share, cents: Math.floor(product / FULL_SHARE), remainder: product % FULL_SHARE };
  });
  const centsLeft = total - portions.reduce((sum, share) => sum + share.cents, 0);
  // Os centavos restantes vão para as maiores frações, mantendo o total exato.
  const byRemainder = [...portions].sort((a, b) => b.remainder - a.remainder);
  for (const share of byRemainder.slice(0, centsLeft)) share.cents += 1;
  return portions;
}

function renderShareResult(total) {
  document.querySelector("#share-base").textContent = total > 0
    ? "Valor a repartir: " + brl.format(total / 100) + " do resultado simples do período."
    : "O período precisa ter resultado positivo para simular a divisão.";
  shareResult.hidden = !(confirmedShares && total > 0);
  if (shareResult.hidden) return;
  shareValues.replaceChildren(...divideResult(total, confirmedShares).map(share => {
    const row = element("div", "share-value");
    row.append(element("dt", "", `${share.name} (${formatPercentage(share.basisPoints)}%)`),
      element("dd", "", brl.format(share.cents / 100)));
    return row;
  }));
}

document.querySelector("#add-person").addEventListener("click", () => {
  const input = addPerson();
  refreshPeople();
  invalidateShare();
  input.focus();
});
people.addEventListener("input", invalidateShare);

shareForm.addEventListener("submit", event => {
  event.preventDefault();
  invalidateShare();
  const shares = [];
  for (const row of people.children) {
    const name = row.querySelector(".participant-name");
    const percent = row.querySelector(".participant-percent");
    const basisPoints = percentToBasisPoints(percent.value);
    if (!name.value.trim() || basisPoints === null) {
      const input = !name.value.trim() ? name : percent;
      shareMessage(input === name ? "Informe o nome fictício de cada participante." : "Informe um percentual de 0% a 100%, com até duas casas decimais.");
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    shares.push({ id: row.dataset.personId, name: name.value.trim(), basisPoints });
  }
  const total = shareTotal(shares);
  if (!uniqueNames(shares) || total !== FULL_SHARE) {
    shareMessage(total !== FULL_SHARE ? `Os percentuais somam ${formatPercentage(total)}%. Ajuste para chegar a 100%.` : "Use nomes fictícios diferentes para cada participante.");
    return;
  }
  const { result } = summarize(movements.filter(inPeriod));
  if (result <= 0) {
    shareMessage("Escolha um período com resultado positivo para simular a partilha.");
    return;
  }
  confirmedShares = shares;
  shareCache.set(activeField.id, shares);
  persist(keyFor(SHARE_RULE_KEY, activeField), shares);
  renderShareResult(result);
});

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? Date.now() + "-" + Math.random();
}

function readSession() {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function changeSession(value) {
  // A sessão é um estado da demonstração, sem autenticação.
  try {
    if (value === null) sessionStorage.removeItem(SESSION_KEY);
    else sessionStorage.setItem(SESSION_KEY, value);
  } catch {
    // O fluxo continua nesta aba quando a sessão não pode ser persistida.
  }
}

function showScreen(name, moveFocus = true) {
  for (const [key, screen] of Object.entries(screens)) screen.hidden = key !== name;
  if (moveFocus) screens[name].querySelector("h1").focus();
}

function renderFields() {
  const rows = fields.map(field => {
    const row = element("li", "field-row");
    const details = element("div", "field-details");
    details.append(element("p", "expense-description", field.name));
    const context = [field.crop, field.city].filter(Boolean).join(" · ");
    if (context) details.append(element("p", "expense-date", context));
    if (field.description) details.append(element("p", "expense-date", field.description));

    const open = element("button", "button button-edit", "Abrir");
    open.type = "button";
    open.setAttribute("aria-label", "Abrir roça: " + field.name);
    open.addEventListener("click", () => openField(field));
    const actions = element("div", "field-actions");
    actions.append(open);
    // As roças de demonstração são fornecidas pelo sistema.
    if (field.id !== EXAMPLE_FIELD.id && field.id !== LEGACY_EXAMPLE_FIELD.id) {
      const remove = element("button", "button button-edit button-delete", "Excluir");
      remove.type = "button";
      remove.setAttribute("aria-label", "Excluir roça: " + field.name);
      remove.addEventListener("click", () => deleteField(field));
      actions.append(remove);
    }
    row.append(details, actions);
    return row;
  });
  fieldList.replaceChildren(...rows);
}

function deleteField(field) {
  if (!window.confirm('Excluir a roça "' + field.name + '"? Todos os lançamentos e a partilha dessa roça serão apagados. Esta ação não pode ser desfeita.')) return;

  const remaining = fields.filter(item => item.id !== field.id);
  const savedLocally = storageAvailable;
  if (savedLocally) {
    persist(FIELDS_KEY, remaining);
    if (!storageAvailable) {
      fieldFeedback.textContent = "Não foi possível excluir a roça. Tente novamente.";
      return;
    }
    try {
      localStorage.removeItem(keyFor(MOVEMENTS_KEY, field));
      localStorage.removeItem(keyFor(EXPENSES_KEY, field));
      localStorage.removeItem(keyFor(SHARE_RULE_KEY, field));
    } catch {
      storageAvailable = false;
      warning.textContent = "Não foi possível limpar todos os registros locais da roça excluída.";
    }
  }
  fields = remaining;
  movementCache.delete(field.id);
  shareCache.delete(field.id);
  renderFields();
  addFieldButton.focus();
  fieldFeedback.textContent = savedLocally
    ? (storageAvailable ? "Roça excluída." : "Roça excluída da lista. Não foi possível limpar todos os registros locais.")
    : "Roça removida da lista nesta sessão.";
}

function openField(field, moveFocus = true) {
  activeField = field;
  movements = movementCache.get(field.id) ?? loadMovements(field);
  movementCache.set(field.id, movements);
  fieldTitle.textContent = field.name;
  feedback.textContent = "";
  clearPeriod();
  resetShareForm(shareCache.get(field.id) ?? loadShareRule(field));
  changeSession(field.id);
  showView("summary");
  renderActivity();
  showScreen("activity", moveFocus);
}

function showFields(moveFocus = true) {
  activeField = null;
  fieldFeedback.textContent = "";
  changeSession("");
  renderFields();
  showScreen("fields", moveFocus);
}

document.querySelector("#login").addEventListener("click", () => showFields());
document.querySelector("#back-fields").addEventListener("click", () => showFields());
document.querySelector("#logout").addEventListener("click", () => {
  changeSession(null);
  showScreen("login");
});

const requiredFieldInputs = [
  [fieldName, "Informe o nome da roça."],
  [fieldForm.elements.crop, "Informe o que você planta."],
  [fieldForm.elements.city, "Informe o município."],
];

for (const [input] of requiredFieldInputs) {
  input.addEventListener("input", () => fieldError(input));
}

addFieldButton.addEventListener("click", () => {
  fieldForm.reset();
  for (const [input] of requiredFieldInputs) fieldError(input);
  fieldDialog.showModal();
});
document.querySelector("#cancel-field").addEventListener("click", () => fieldDialog.close());
fieldDialog.addEventListener("close", () => addFieldButton.focus());
fieldForm.addEventListener("submit", event => {
  event.preventDefault();
  let firstInvalidInput = null;
  for (const [input, message] of requiredFieldInputs) {
    const error = input.value.trim() ? "" : message;
    fieldError(input, error);
    if (error) firstInvalidInput ??= input;
  }
  if (firstInvalidInput) {
    firstInvalidInput.focus();
    return;
  }

  fields = [...fields, {
    id: makeId(),
    name: fieldName.value.trim(),
    crop: fieldForm.elements.crop.value.trim(),
    city: fieldForm.elements.city.value.trim(),
    description: fieldForm.elements.fieldDescription.value.trim(),
  }];
  persist(FIELDS_KEY, fields);
  renderFields();
  fieldDialog.close();
  fieldFeedback.textContent = storageAvailable ? "Roça cadastrada." : "Roça cadastrada nesta sessão.";
});

window.addEventListener("storage", event => {
  if (!storageAvailable) return;
  if (event.key === FIELDS_KEY) {
    fields = loadFields();
    if (activeField && !fields.some(field => field.id === activeField.id)) {
      movementCache.delete(activeField.id);
      shareCache.delete(activeField.id);
      if (dialog.open) dialog.close();
      showFields();
      fieldFeedback.textContent = "Esta roça foi excluída em outra aba.";
    } else {
      renderFields();
    }
  }
  const shareField = fields.find(field => keyFor(SHARE_RULE_KEY, field) === event.key);
  if (shareField) shareCache.delete(shareField.id);
  const changedField = fields.find(field => keyFor(MOVEMENTS_KEY, field) === event.key);
  if (!changedField) return;
  movementCache.delete(changedField.id);
  if (activeField?.id === changedField.id) {
    movements = loadMovements(activeField);
    movementCache.set(activeField.id, movements);
    renderActivity();
    feedback.textContent = "Lançamentos atualizados a partir de outra aba.";
  }
});

const session = readSession();
const previousField = fields.find(field => field.id === session);
if (previousField) openField(previousField, false);
else if (session !== null) showFields(false);
