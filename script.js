"use strict";

const STORAGE_KEY = "soraBookings";
const timeButtons = Array.from(document.querySelectorAll(".time-option"));
const bookingForm = document.getElementById("bookingForm");
const bookingDate = document.getElementById("date");
const bookingRows = document.getElementById("bookingRows");
const toast = document.getElementById("toast");
const formatInputDate = date => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, "0"),
  String(date.getDate()).padStart(2, "0")
].join("-");

let records = [];
let selectedTime = "";
let activeEditId = null;
let toastTimer;
let storageReady = true;

function getTodayString() {
  return formatInputDate(new Date());
}

function updateDateMinimum() {
  bookingDate.min = getTodayString();
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 3200);
}

function loadRecords() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) return;

    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed) || parsed.some(record =>
      !record || typeof record !== "object" || Array.isArray(record)
    )) {
      throw new TypeError("Saved bookings have an invalid format.");
    }
    records = parsed;
  } catch (error) {
    storageReady = false;
    showToast("Saved bookings could not be read. Please check this browser's storage.");
    console.error("Unable to load Sora bookings:", error);
  }
}

function persistRecords(nextRecords) {
  if (!storageReady) {
    showToast("Bookings are unavailable because saved browser data could not be read.");
    return false;
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextRecords));
    records = nextRecords;
    return true;
  } catch (error) {
    showToast("Your booking could not be saved. Check your browser storage and try again.");
    console.error("Unable to save Sora bookings:", error);
    return false;
  }
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function createReference() {
  const datePart = Date.now().toString(36).toUpperCase();
  const randomPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SORA-${datePart}-${randomPart}`;
}

function setError(field, message) {
  const errorId = field === "customerName" ? "nameError" : `${field}Error`;
  const error = document.getElementById(errorId);
  const input = document.getElementById(field);
  if (error) error.textContent = message;
  if (input) input.setAttribute("aria-invalid", message ? "true" : "false");
}

function clearErrors() {
  ["service", "date", "time", "customerName", "email", "phone"].forEach(field => {
    const errorId = field === "customerName" ? "nameError" : `${field}Error`;
    const error = document.getElementById(errorId);
    const input = document.getElementById(field);
    if (error) error.textContent = "";
    if (input) input.removeAttribute("aria-invalid");
  });
  document.getElementById("formMessage").textContent = "";
}

function hasTimeConflict(date, time, ignoreId) {
  return records.some(record =>
    record.id !== ignoreId &&
    record.date === date &&
    record.time === time &&
    record.status !== "Cancelled"
  );
}

function updateTimeAvailability() {
  const date = bookingDate.value;
  if (date && selectedTime && hasTimeConflict(date, selectedTime, activeEditId)) selectedTime = "";
  timeButtons.forEach(button => {
    const isBooked = Boolean(date && hasTimeConflict(date, button.dataset.time, activeEditId));
    button.disabled = isBooked;
    button.setAttribute("aria-pressed", String(selectedTime === button.dataset.time));
    button.classList.toggle("selected", selectedTime === button.dataset.time);
    button.setAttribute("aria-label", isBooked
      ? `${button.dataset.time}, already booked`
      : button.dataset.time);
  });
}

function formatDate(date) {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function renderBookings() {
  const search = document.getElementById("searchBookings").value.trim().toLowerCase();
  const status = document.getElementById("statusFilter").value;
  const visibleRecords = records.filter(record => {
    const matchesSearch = [
      record.reference, record.name, record.service, record.email
    ].some(value => String(value || "").toLowerCase().includes(search));
    return matchesSearch && (status === "all" || record.status === status);
  });

  if (visibleRecords.length === 0) {
    const message = records.length === 0
      ? "No bookings yet. Your next moment can start above."
      : "No bookings match your search.";
    bookingRows.innerHTML = `<tr><td colspan="5" class="empty-state">${message}</td></tr>`;
    return;
  }

  bookingRows.innerHTML = visibleRecords.map(record => {
    const actions = [];
    if (record.status === "Confirmed") {
      actions.push(`<button type="button" class="table-action" data-action="edit" data-id="${escapeHTML(record.id)}">Edit</button>`);
      actions.push(`<button type="button" class="table-action" data-action="complete" data-id="${escapeHTML(record.id)}">Complete</button>`);
      actions.push(`<button type="button" class="table-action cancel" data-action="cancel" data-id="${escapeHTML(record.id)}">Cancel</button>`);
    }
    actions.push(`<button type="button" class="table-action cancel" data-action="delete" data-id="${escapeHTML(record.id)}">Delete</button>`);
    return `<tr>
      <td><strong>${escapeHTML(record.reference)}</strong></td>
      <td><strong>${escapeHTML(record.name)}</strong><small>${escapeHTML(record.service)}</small></td>
      <td>${escapeHTML(formatDate(record.date))}<br><small>${escapeHTML(record.time)}</small></td>
      <td><span class="status ${escapeHTML(record.status)}">${escapeHTML(record.status)}</span></td>
      <td>${actions.join("")}</td>
    </tr>`;
  }).join("");
}

function showConfirmation(record) {
  document.getElementById("confirmRef").textContent = record.reference;
  document.getElementById("confirmDetails").innerHTML = `
    <div><span>SERVICE</span>${escapeHTML(record.service)}</div>
    <div><span>DATE &amp; TIME</span>${escapeHTML(formatDate(record.date))} · ${escapeHTML(record.time)}</div>
    <div><span>GUEST</span>${escapeHTML(record.name)}</div>
    <div><span>EMAIL</span>${escapeHTML(record.email)}</div>`;
  const confirmation = document.getElementById("confirmation");
  confirmation.classList.remove("hidden");
  confirmation.scrollIntoView({ behavior: "smooth", block: "center" });
}

function resetTimeSelection() {
  selectedTime = "";
  timeButtons.forEach(button => {
    button.classList.remove("selected");
    button.setAttribute("aria-pressed", "false");
  });
}

function resetBookingForm() {
  activeEditId = null;
  bookingForm.reset();
  resetTimeSelection();
  clearErrors();
  document.getElementById("bookingFormTitle").textContent = "NEW RESERVATION";
  document.getElementById("bookingSubmitButton").innerHTML = "Confirm reservation <span>↗</span>";
  document.getElementById("cancelEdit").classList.add("hidden");
  updateDateMinimum();
  updateTimeAvailability();
}

function startEditing(record) {
  activeEditId = record.id;
  bookingForm.reset();
  clearErrors();
  document.getElementById("service").value = record.service;
  bookingDate.value = record.date;
  document.getElementById("customerName").value = record.name;
  document.getElementById("email").value = record.email;
  document.getElementById("phone").value = record.phone;
  document.getElementById("notes").value = record.notes || "";
  selectedTime = record.time;
  document.getElementById("bookingFormTitle").textContent = "EDIT RESERVATION";
  document.getElementById("bookingSubmitButton").innerHTML = "Save changes <span>↗</span>";
  document.getElementById("cancelEdit").classList.remove("hidden");
  updateDateMinimum();
  updateTimeAvailability();
  document.getElementById("booking").scrollIntoView({ behavior: "smooth" });
}

updateDateMinimum();
loadRecords();
renderBookings();
updateTimeAvailability();

document.querySelectorAll(".service-book").forEach(button => {
  button.addEventListener("click", () => {
    document.getElementById("service").value = button.dataset.service;
    document.getElementById("booking").scrollIntoView({ behavior: "smooth" });
    document.getElementById("date").focus({ preventScroll: true });
  });
});

timeButtons.forEach(button => {
  button.addEventListener("click", () => {
    if (button.disabled) return;
    selectedTime = button.dataset.time;
    document.getElementById("timeError").textContent = "";
    updateTimeAvailability();
  });
});

bookingDate.addEventListener("change", () => {
  resetTimeSelection();
  setError("date", "");
  updateTimeAvailability();
});

bookingForm.addEventListener("submit", event => {
  event.preventDefault();
  clearErrors();
  updateDateMinimum();

  const service = document.getElementById("service").value;
  const date = bookingDate.value;
  const name = document.getElementById("customerName").value.trim();
  const emailInput = document.getElementById("email");
  const email = emailInput.value.trim();
  const phone = document.getElementById("phone").value.trim();
  const phoneDigits = phone.replace(/\D/g, "");
  let valid = true;

  if (!service) {
    setError("service", "Please choose a service.");
    valid = false;
  }
  if (!date || date < getTodayString()) {
    setError("date", "Past dates cannot be booked. Choose today or a future date.");
    valid = false;
  }
  if (!selectedTime) {
    document.getElementById("timeError").textContent = "Please choose an available time.";
    valid = false;
  } else if (hasTimeConflict(date, selectedTime, activeEditId)) {
    document.getElementById("timeError").textContent = "That time was just booked. Please choose another.";
    resetTimeSelection();
    updateTimeAvailability();
    valid = false;
  }
  if (name.length < 2) {
    setError("customerName", "Enter your name (at least 2 characters).");
    valid = false;
  }
  if (!email || !emailInput.checkValidity()) {
    setError("email", "Enter a valid email address.");
    valid = false;
  }
  if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    setError("phone", "Enter a valid contact number.");
    valid = false;
  }

  if (!valid) {
    document.getElementById("formMessage").textContent = "Please review the highlighted fields.";
    return;
  }

  const existingRecord = activeEditId
    ? records.find(item => item.id === activeEditId)
    : null;
  const record = {
    ...(existingRecord || {}),
    id: existingRecord ? existingRecord.id : createReference(),
    reference: existingRecord ? existingRecord.reference : createReference(),
    service,
    date,
    time: selectedTime,
    name,
    email,
    phone,
    notes: document.getElementById("notes").value.trim(),
    status: existingRecord ? existingRecord.status : "Confirmed",
    createdAt: existingRecord ? existingRecord.createdAt : new Date().toISOString()
  };
  const nextRecords = existingRecord
    ? records.map(item => item.id === existingRecord.id ? record : item)
    : [...records, record];

  if (!persistRecords(nextRecords)) return;

  renderBookings();
  showConfirmation(record);
  showToast(existingRecord ? "Your reservation has been updated." : "Your reservation has been saved.");
  resetBookingForm();
});

["service", "customerName", "email", "phone"].forEach(id => {
  document.getElementById(id).addEventListener("input", () => setError(
    id,
    ""
  ));
});

document.getElementById("searchBookings").addEventListener("input", renderBookings);
document.getElementById("statusFilter").addEventListener("change", renderBookings);

bookingRows.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const record = records.find(item => item.id === button.dataset.id);
  if (!record) return;

  const action = button.dataset.action;
  if (action === "edit") {
    if (record.status !== "Confirmed") return;
    startEditing(record);
    return;
  } else if (action === "cancel") {
    if (!window.confirm(`Cancel the reservation ${record.reference}?`)) return;
    const updatedRecords = records.map(item =>
      item.id === record.id ? { ...item, status: "Cancelled" } : item
    );
    if (!persistRecords(updatedRecords)) return;
    showToast("Reservation cancelled.");
  } else if (action === "complete") {
    const updatedRecords = records.map(item =>
      item.id === record.id ? { ...item, status: "Completed" } : item
    );
    if (!persistRecords(updatedRecords)) return;
    showToast("Reservation marked as completed.");
  } else if (action === "delete") {
    if (!window.confirm(`Permanently delete the reservation ${record.reference}?`)) return;
    if (!persistRecords(records.filter(item => item.id !== record.id))) return;
    showToast("Reservation deleted.");
  } else {
    return;
  }

  renderBookings();
  updateTimeAvailability();
});

document.getElementById("newBooking").addEventListener("click", () => {
  document.getElementById("confirmation").classList.add("hidden");
  resetBookingForm();
  document.getElementById("booking").scrollIntoView({ behavior: "smooth" });
});

document.getElementById("cancelEdit").addEventListener("click", resetBookingForm);

const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");
menuToggle.addEventListener("click", () => {
  const isOpen = mainNav.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(isOpen));
  menuToggle.textContent = isOpen ? "×" : "☰";
});

mainNav.querySelectorAll("a").forEach(link => {
  link.addEventListener("click", () => {
    mainNav.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.textContent = "☰";
  });
});
