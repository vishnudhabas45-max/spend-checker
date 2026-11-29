const API_BASE = "https://spend-checker-backend.onrender.com";
const TOKEN_KEY = "spend_checker_token";

let transactions = [];
let categoryChart = null;
let incomeExpenseChart = null;
let spendingTrendChart = null;

// ELEMENT HELPERS
const getElement = (id) => document.getElementById(id);

function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function formatMoney(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(Number(amount) || 0);
}

function localDate() {
    const date = new Date();
    const offset = date.getTimezoneOffset();

    return new Date(date.getTime() - offset * 60000)
        .toISOString()
        .split("T")[0];
}

function showMessage(id, message, success = false) {
    const element = getElement(id);

    if (!element) return;

    element.textContent = message;
    element.style.color = success ? "#20c982" : "#ff6b6b";
}


// API REQUEST
async function apiRequest(endpoint, options = {}) {
    const headers = {
        ...(options.headers || {})
    };

    if (getToken()) {
        headers.Authorization = `Bearer ${getToken()}`;
    }

    if (options.body && !(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        if (response.status === 401) {
            logout();
        }

        throw new Error(
            data.detail || data.message || "Something went wrong."
        );
    }

    return data;
}


// USERNAME-BASED AUTHENTICATION FIELDS
function configureUsernameFields() {

    const registerEmail = getElement("register-email");
    const loginEmail = getElement("login-email");

    if (registerEmail) {

        // Remove required validation from hidden email field
        registerEmail.required = false;
        registerEmail.removeAttribute("required");
        registerEmail.disabled = true;

        const emailField =
            registerEmail.closest(".form-group") ||
            registerEmail.parentElement;

        if (emailField) {
            emailField.style.display = "none";
        }
    }

    if (loginEmail) {

        loginEmail.type = "text";
        loginEmail.placeholder = "Enter your username";
        loginEmail.autocomplete = "username";

        const label = document.querySelector(
            'label[for="login-email"]'
        );

        if (label) {
            label.textContent = "Username";
        }
    }
}

configureUsernameFields();


// AUTHENTICATION TABS

getElement("login-tab").addEventListener("click", () => {

    getElement("login-form").classList.remove("hidden");
    getElement("register-form").classList.add("hidden");

    getElement("login-tab").classList.add("active");
    getElement("register-tab").classList.remove("active");

});

getElement("register-tab").addEventListener("click", () => {

    getElement("register-form").classList.remove("hidden");
    getElement("login-form").classList.add("hidden");

    getElement("register-tab").classList.add("active");
    getElement("login-tab").classList.remove("active");

});


// REGISTRATION

getElement("register-form").addEventListener("submit", async (event) => {

    event.preventDefault();

    const username = getElement("register-username").value.trim();
    const password = getElement("register-password").value;

    try {

        await apiRequest("/register", {
            method: "POST",

            body: JSON.stringify({
                username,
                password
            })
        });

        showMessage(
            "register-message",
            "Account created successfully! Please login.",
            true
        );

        getElement("register-form").reset();

    } catch (error) {

        showMessage("register-message", error.message);

    }

});


// LOGIN

getElement("login-form").addEventListener("submit", async (event) => {

    event.preventDefault();

    const username = getElement("login-username")
        ? getElement("login-username").value.trim()
        : getElement("login-email").value.trim();

    const password = getElement("login-password").value;

    try {

        const data = await apiRequest("/login", {
            method: "POST",

            body: JSON.stringify({
                username,
                password
            })
        });

        localStorage.setItem(TOKEN_KEY, data.access_token);

        await openApplication();

    } catch (error) {

        showMessage("login-message", error.message);

    }

});


// OPEN APPLICATION

async function openApplication() {

    try {

        const user = await apiRequest("/users/me");

        getElement("auth-section").classList.add("hidden");
        getElement("app-section").classList.remove("hidden");

        getElement("welcome-user").textContent =
            `Welcome back, ${user.username}!`;

        getElement("profile-avatar").textContent =
            user.username.charAt(0).toUpperCase();

        getElement("current-date").textContent =
            new Date().toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric"
            });

        getElement("transaction-date").value = localDate();

        await loadAll();

    } catch (error) {

        console.error(error);
        logout();

    }
}


// LOAD DASHBOARD AND TRANSACTIONS

async function loadAll() {

    try {

        const [dashboard, transactionData] = await Promise.all([
            apiRequest("/dashboard"),
            apiRequest("/transactions")
        ]);

        transactions = transactionData;

        getElement("total-balance").textContent =
            formatMoney(dashboard.balance);

        getElement("total-income").textContent =
            formatMoney(dashboard.total_income);

        getElement("total-expenses").textContent =
            formatMoney(dashboard.total_expenses);

        getElement("transaction-count").textContent =
            dashboard.transaction_count;

        renderTransactions();
        renderCharts();

    } catch (error) {

        console.error("Dashboard loading error:", error);

    }

}


// ADD TRANSACTION

getElement("transaction-form").addEventListener("submit", async (event) => {

    event.preventDefault();

    const transaction = {

        title: getElement("transaction-title").value.trim(),

        amount: Number(
            getElement("transaction-amount").value
        ),

        transaction_type: getElement("transaction-type").value,

        category: getElement("transaction-category").value,

        date: getElement("transaction-date").value,

        description:
            getElement("transaction-description").value.trim() || null

    };

    try {

        await apiRequest("/transactions", {
            method: "POST",
            body: JSON.stringify(transaction)
        });

        getElement("transaction-form").reset();

        getElement("transaction-date").value = localDate();

        showMessage(
            "transaction-message",
            "Transaction added successfully!",
            true
        );

        await loadAll();

    } catch (error) {

        showMessage("transaction-message", error.message);

    }

});


// RENDER TRANSACTION HISTORY

function renderTransactions() {

    const tbody = getElement("transactions-table-body");

    if (!transactions.length) {

        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="empty-table">
                    No transactions found.
                </td>
            </tr>
        `;

        return;
    }

    tbody.innerHTML = transactions.map(transaction => {

        const isIncome =
            transaction.transaction_type === "income";

        return `
            <tr>

                <td>
                    <strong>${escapeHTML(transaction.title)}</strong>
                </td>

                <td>
                    ${escapeHTML(transaction.category)}
                </td>

                <td>
                    ${escapeHTML(transaction.date)}
                </td>

                <td style="color:${isIncome ? "#20c982" : "#ff6b6b"}">
                    ${isIncome ? "Income" : "Expense"}
                </td>

                <td style="color:${isIncome ? "#20c982" : "#ff6b6b"}">
                    ${isIncome ? "+" : "-"}${formatMoney(transaction.amount)}
                </td>

                <td>

                    <button onclick="editTransaction(${Number(transaction.id)})">
                        Edit
                    </button>

                    <button onclick="deleteTransaction(${Number(transaction.id)})">
                        Delete
                    </button>

                </td>

            </tr>
        `;

    }).join("");

}


// EDIT TRANSACTION

async function editTransaction(id) {

    const transaction = transactions.find(item => item.id === id);

    if (!transaction) return;

    const title = prompt(
        "Transaction title:",
        transaction.title
    );

    if (title === null) return;

    const amountInput = prompt(
        "Amount:",
        transaction.amount
    );

    if (amountInput === null) return;

    const amount = Number(amountInput);

    if (!title.trim() || !Number.isFinite(amount) || amount <= 0) {

        alert("Please enter a valid title and amount.");
        return;

    }

    const category = prompt(
        "Category:",
        transaction.category
    );

    if (category === null) return;

    if (!category.trim()) {

        alert("Category cannot be empty.");
        return;

    }

    try {

        await apiRequest(`/transactions/${id}`, {

            method: "PUT",

            body: JSON.stringify({

                title: title.trim(),

                amount,

                category: category.trim()

            })

        });

        await loadAll();

        alert("Transaction updated successfully!");

    } catch (error) {

        alert(error.message);

    }

}


// DELETE TRANSACTION

async function deleteTransaction(id) {

    if (!confirm("Are you sure you want to delete this transaction?")) {
        return;
    }

    try {

        await apiRequest(`/transactions/${id}`, {
            method: "DELETE"
        });

        await loadAll();

    } catch (error) {

        alert(error.message);

    }

}


// CHART DEFAULT OPTIONS

function getChartOptions() {

    return {

        responsive: true,

        maintainAspectRatio: false,

        plugins: {

            legend: {

                labels: {

                    color: "#aab8af",

                    usePointStyle: true,

                    padding: 18

                }

            }

        }

    };

}


// EMPTY CHART MESSAGE

function setChartEmpty(canvasId, emptyId, hasData) {

    getElement(canvasId).style.display =
        hasData ? "block" : "none";

    getElement(emptyId).style.display =
        hasData ? "none" : "flex";

}


// RENDER ALL CHARTS

function renderCharts() {

    renderCategoryChart();

    renderIncomeExpenseChart();

    renderSpendingTrendChart();

}


// 1. EXPENSE CATEGORY DOUGHNUT CHART

function renderCategoryChart() {

    const categoryTotals = {};

    transactions

        .filter(item => item.transaction_type === "expense")

        .forEach(item => {

            const category = item.category;

            categoryTotals[category] =
                (categoryTotals[category] || 0) +
                Number(item.amount);

        });

    const labels = Object.keys(categoryTotals);

    const values = Object.values(categoryTotals);

    setChartEmpty(
        "category-chart",
        "category-chart-empty",
        values.length > 0
    );

    if (categoryChart) {

        categoryChart.destroy();

        categoryChart = null;

    }

    if (!values.length) return;

    categoryChart = new Chart(
        getElement("category-chart"),
        {

            type: "doughnut",

            data: {

                labels,

                datasets: [{

                    data: values,

                    backgroundColor: [
                        "#20c982",
                        "#65a9ff",
                        "#ff6b6b",
                        "#f4bd50",
                        "#a78bfa",
                        "#38bdf8",
                        "#fb923c",
                        "#e879f9"
                    ],

                    borderColor: "#151c19",

                    borderWidth: 4,

                    hoverOffset: 8

                }]

            },

            options: {

                ...getChartOptions(),

                cutout: "70%"

            }

        }
    );

}


// 2. MONTHLY INCOME VS EXPENSES BAR CHART

function renderIncomeExpenseChart() {

    const monthlyData = {};

    transactions.forEach(item => {

        const month = String(item.date).slice(0, 7);

        if (!monthlyData[month]) {

            monthlyData[month] = {
                income: 0,
                expenses: 0
            };

        }

        if (item.transaction_type === "income") {

            monthlyData[month].income += Number(item.amount);

        } else {

            monthlyData[month].expenses += Number(item.amount);

        }

    });

    const months = Object.keys(monthlyData).sort();

    setChartEmpty(
        "income-expense-chart",
        "income-expense-chart-empty",
        months.length > 0
    );

    if (incomeExpenseChart) {

        incomeExpenseChart.destroy();

        incomeExpenseChart = null;

    }

    if (!months.length) return;

    const labels = months.map(month => {

        const [year, monthNumber] = month.split("-");

        return new Date(
            Number(year),
            Number(monthNumber) - 1
        ).toLocaleDateString("en-IN", {

            month: "short",

            year: "2-digit"

        });

    });

    incomeExpenseChart = new Chart(
        getElement("income-expense-chart"),
        {

            type: "bar",

            data: {

                labels,

                datasets: [

                    {

                        label: "Income",

                        data: months.map(
                            month => monthlyData[month].income
                        ),

                        backgroundColor: "#20c982",

                        borderRadius: 6

                    },

                    {

                        label: "Expenses",

                        data: months.map(
                            month => monthlyData[month].expenses
                        ),

                        backgroundColor: "#ff6b6b",

                        borderRadius: 6

                    }

                ]

            },

            options: {

                ...getChartOptions(),

                scales: {

                    x: {

                        ticks: {
                            color: "#8d9b93"
                        },

                        grid: {
                            display: false
                        }

                    },

                    y: {

                        beginAtZero: true,

                        ticks: {
                            color: "#8d9b93"
                        },

                        grid: {
                            color: "#27332d"
                        }

                    }

                }

            }

        }
    );

}


// 3. SPENDING TREND LINE CHART

function renderSpendingTrendChart() {

    const dailyExpenses = {};

    transactions

        .filter(item => item.transaction_type === "expense")

        .forEach(item => {

            const date = String(item.date);

            dailyExpenses[date] =
                (dailyExpenses[date] || 0) +
                Number(item.amount);

        });

    const dates = Object.keys(dailyExpenses).sort();

    setChartEmpty(
        "spending-trend-chart",
        "spending-trend-chart-empty",
        dates.length > 0
    );

    if (spendingTrendChart) {

        spendingTrendChart.destroy();

        spendingTrendChart = null;

    }

    if (!dates.length) return;

    const labels = dates.map(date => {

        return new Date(`${date}T00:00:00`)
            .toLocaleDateString("en-IN", {

                day: "numeric",

                month: "short"

            });

    });

    spendingTrendChart = new Chart(
        getElement("spending-trend-chart"),
        {

            type: "line",

            data: {

                labels,

                datasets: [{

                    label: "Daily Expenses",

                    data: dates.map(
                        date => dailyExpenses[date]
                    ),

                    borderColor: "#20c982",

                    backgroundColor: "rgba(32, 201, 130, 0.12)",

                    fill: true,

                    tension: 0.35,

                    pointRadius: 4,

                    pointBackgroundColor: "#20c982"

                }]

            },

            options: {

                ...getChartOptions(),

                scales: {

                    x: {

                        ticks: {
                            color: "#8d9b93"
                        },

                        grid: {
                            display: false
                        }

                    },

                    y: {

                        beginAtZero: true,

                        ticks: {
                            color: "#8d9b93"
                        },

                        grid: {
                            color: "#27332d"
                        }

                    }

                }

            }

        }
    );

}


// REFRESH BUTTON

getElement("refresh-btn").addEventListener("click", loadAll);


// LOGOUT

function logout() {

    localStorage.removeItem(TOKEN_KEY);

    transactions = [];

    if (categoryChart) {
        categoryChart.destroy();
    }

    if (incomeExpenseChart) {
        incomeExpenseChart.destroy();
    }

    if (spendingTrendChart) {
        spendingTrendChart.destroy();
    }

    categoryChart = null;
    incomeExpenseChart = null;
    spendingTrendChart = null;

    getElement("app-section").classList.add("hidden");

    getElement("auth-section").classList.remove("hidden");

    getElement("login-form").reset();

    getElement("register-form").reset();

}

getElement("logout-btn").addEventListener("click", logout);


// NAVIGATION

document.querySelectorAll(".nav-link").forEach(link => {

    link.addEventListener("click", () => {

        document.querySelectorAll(".nav-link").forEach(item => {

            item.classList.remove("active");

        });

        link.classList.add("active");

    });

});


// RESTORE SESSION

async function initializeApp() {

    getElement("transaction-date").value = localDate();

    if (getToken()) {

        await openApplication();

    }

}

initializeApp();