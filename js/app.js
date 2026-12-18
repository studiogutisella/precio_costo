// ==========================================
// 1. ESTADO GLOBAL Y PERSISTENCIA
// ==========================================
const STORAGE_KEY = 'calculadora_costos_pieza_v1';

let state = {
    theme: null,           // 'light' | 'dark'
    currency: 'USD',       // 'USD' | 'VES'
    exchangeRate: 50.00,   // Tasa Bs por 1 USD
    materials: [],         // Array de { id, name, priceUSD, yieldCount }
    profitMargin: 50,      // Porcentaje de ganancia (%)
    batchQty: 10,          // Cantidad de piezas para cotizar lote
    editingId: null        // ID del material que se está editando inline
};

let clearConfirmTimeout = null;
let isConfirmingClear = false;

function generateId() {
    return 'mat_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
}

// Cargar estado guardado al iniciar
function loadState() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            state = {
                ...state,
                ...parsed,
                editingId: null // Siempre iniciar sin edición activa
            };

            // Validar valores cargados para evitar NaN o divisiones por cero
            if (!isFinite(state.exchangeRate) || state.exchangeRate <= 0) {
                state.exchangeRate = 50.00;
            }
            if (!Array.isArray(state.materials)) {
                state.materials = [];
            } else {
                state.materials = state.materials.filter(
                    (m) => m && typeof m.name === 'string' && isFinite(m.priceUSD) && m.priceUSD > 0 && isFinite(m.yieldCount) && m.yieldCount >= 1
                );
            }
            if (!isFinite(state.profitMargin) || state.profitMargin < 0) {
                state.profitMargin = 50;
            }
            if (!isFinite(state.batchQty) || state.batchQty < 1) {
                state.batchQty = 10;
            }
        } else {
            // Cargar ejemplo inicial por defecto la primera vez para claridad inmediata
            state.materials = [
                { id: generateId(), name: 'Tabla de madera', priceUSD: 20.00, yieldCount: 40 },
                { id: generateId(), name: 'Bote de pintura', priceUSD: 15.00, yieldCount: 100 }
            ];
        }

        // Determinar tema inicial (guardado o preferencia del sistema)
        if (!state.theme) {
            const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
            state.theme = prefersDark ? 'dark' : 'light';
        }
    } catch (err) {
        console.error('Error cargando datos locales:', err);
        state.theme = 'light';
    }
}

function saveState() {
    try {
        const toSave = {
            theme: state.theme,
            currency: state.currency,
            exchangeRate: state.exchangeRate,
            materials: state.materials,
            profitMargin: state.profitMargin,
            batchQty: state.batchQty
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch (err) {
        console.error('Error guardando datos locales:', err);
    }
}

function applyTheme() {
    if (state.theme === 'dark') {
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.classList.remove('dark');
    }
}

function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    saveState();
    showToast(state.theme === 'dark' ? 'Modo oscuro activado' : 'Modo claro activado', 'info');
}

// ==========================================
// 2. FORMATEO DE MONEDA Y CONVERSIONES
// ==========================================
function formatUSD(amount) {
    if (!isFinite(amount) || amount === 0) return '$0.00';
    // Si el costo por pieza es muy pequeño (ej. $0.004), mostrar hasta 4 decimales para precisión
    if (Math.abs(amount) < 0.01) {
        return '$' + amount.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 4 });
    }
    return '$' + amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatVES(amountUSD) {
    const amountVES = amountUSD * state.exchangeRate;
    if (!isFinite(amountVES) || amountVES === 0) return 'Bs. 0,00';
    if (Math.abs(amountVES) < 0.01) {
        return 'Bs. ' + amountVES.toLocaleString('es-VE', { minimumFractionDigits: 3, maximumFractionDigits: 4 });
    }
    return 'Bs. ' + amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatPrimary(amountUSD) {
    return state.currency === 'USD' ? formatUSD(amountUSD) : formatVES(amountUSD);
}

function formatSecondary(amountUSD) {
    return state.currency === 'USD' ? formatVES(amountUSD) : formatUSD(amountUSD);
}

// ==========================================
// 3. NOTIFICACIONES TOAST (SIN ALERT)
// ==========================================
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    const colors = {
        success: 'bg-slate-900 dark:bg-slate-800 text-white border-l-4 border-emerald-500',
        error: 'bg-slate-900 dark:bg-slate-800 text-white border-l-4 border-rose-500',
        info: 'bg-slate-900 dark:bg-slate-800 text-white border-l-4 border-amber-400'
    };

    toast.className = `${colors[type] || colors.info} px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-medium pointer-events-auto fade-in flex items-center justify-between gap-3`;
    toast.innerHTML = `<span>${escapeHTML(message)}</span>`;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(6px)';
        toast.style.transition = 'all 0.2s ease';
        setTimeout(() => toast.remove(), 220);
    }, 3000);
}

function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// ==========================================
// 4. CONTROLADORES DE INTERFAZ Y EVENTOS
// ==========================================
function setCurrency(newCurrency) {
    if (state.currency === newCurrency) return;
    state.currency = newCurrency;
    state.editingId = null; // Cerrar edición inline al cambiar moneda para evitar confusiones
    saveState();
    updateCurrencyUI();
    updateLiveInputPreview();
    renderAll();
    showToast(`Moneda principal cambiada a ${newCurrency === 'USD' ? 'Dólares ($)' : 'Bolívares (Bs.)'}`, 'info');
}

function updateCurrencyUI() {
    const btnUsd = document.getElementById('btn-currency-usd');
    const btnVes = document.getElementById('btn-currency-ves');
    const formBadge = document.getElementById('form-currency-badge');
    const inputSymbol = document.getElementById('input-price-symbol');

    if (state.currency === 'USD') {
        btnUsd.className = 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs sm:text-sm font-bold transition-all cursor-pointer bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-sm';
        btnVes.className = 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs sm:text-sm font-bold transition-all cursor-pointer text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white';
        formBadge.textContent = 'Precios en Dólares ($)';
        formBadge.className = 'text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 whitespace-nowrap';
        inputSymbol.textContent = '$';
    } else {
        btnVes.className = 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs sm:text-sm font-bold transition-all cursor-pointer bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-sm';
        btnUsd.className = 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs sm:text-sm font-bold transition-all cursor-pointer text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white';
        formBadge.textContent = 'Precios en Bolívares (Bs.)';
        formBadge.className = 'text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800/60 whitespace-nowrap';
        inputSymbol.textContent = 'Bs.';
    }
}

// Vista previa en tiempo real mientras se escribe en el formulario
function updateLiveInputPreview() {
    const rawPrice = parseFloat(document.getElementById('mat-price').value) || 0;
    const rawYield = parseInt(document.getElementById('mat-yield').value, 10) || 0;

    const priceUSD = state.currency === 'USD' ? rawPrice : (rawPrice / state.exchangeRate);
    const conversionEl = document.getElementById('input-price-conversion');
    const unitPreviewEl = document.getElementById('input-unit-preview');

    if (rawPrice > 0) {
        conversionEl.textContent = `Equivale a ${formatSecondary(priceUSD)}`;
    } else {
        conversionEl.textContent = state.currency === 'USD' ? 'Equivale a Bs. 0,00' : 'Equivale a $0.00';
    }

    if (rawPrice > 0 && rawYield > 0) {
        const unitUSD = priceUSD / rawYield;
        unitPreviewEl.textContent = `Costo por pieza: ${formatPrimary(unitUSD)}`;
    } else {
        unitPreviewEl.textContent = `Costo por pieza: ${state.currency === 'USD' ? '$0.00' : 'Bs. 0,00'}`;
    }
}

function handleAddMaterial(e) {
    e.preventDefault();

    const nameInput = document.getElementById('mat-name');
    const priceInput = document.getElementById('mat-price');
    const yieldInput = document.getElementById('mat-yield');

    const name = nameInput.value.trim();
    const rawPrice = parseFloat(priceInput.value);
    const yieldCount = parseInt(yieldInput.value, 10);

    if (!name) {
        showToast('Escribe el nombre del material.', 'error');
        nameInput.focus();
        return;
    }
    if (isNaN(rawPrice) || rawPrice <= 0) {
        showToast('Ingresa un precio válido mayor a 0.', 'error');
        priceInput.focus();
        return;
    }
    if (isNaN(yieldCount) || yieldCount < 1) {
        showToast('Indica cuántas piezas salen (mínimo 1).', 'error');
        yieldInput.focus();
        return;
    }

    // Convertir siempre a USD internamente para mantener consistencia matemática
    const priceUSD = state.currency === 'USD' ? rawPrice : (rawPrice / state.exchangeRate);

    state.materials.push({
        id: generateId(),
        name,
        priceUSD,
        yieldCount
    });

    saveState();
    renderAll();

    // Limpiar formulario y enfocar nombre para carga rápida
    nameInput.value = '';
    priceInput.value = '';
    yieldInput.value = '';
    updateLiveInputPreview();
    nameInput.focus();

    showToast(`"${name}" agregado a la lista`, 'success');
}

function deleteMaterial(id) {
    const mat = state.materials.find((m) => m.id === id);
    state.materials = state.materials.filter((m) => m.id !== id);
    if (state.editingId === id) state.editingId = null;
    saveState();
    renderAll();
    if (mat) showToast(`Material "${mat.name}" eliminado`, 'info');
}

function startEditMaterial(id) {
    state.editingId = id;
    renderMaterialsList();
    const editNameEl = document.getElementById(`edit-name-${id}`);
    if (editNameEl) editNameEl.focus();
}

function cancelEditMaterial() {
    state.editingId = null;
    renderMaterialsList();
}

function saveEditMaterial(id) {
    const nameEl = document.getElementById(`edit-name-${id}`);
    const priceEl = document.getElementById(`edit-price-${id}`);
    const yieldEl = document.getElementById(`edit-yield-${id}`);

    if (!nameEl || !priceEl || !yieldEl) return;

    const name = nameEl.value.trim();
    const rawPrice = parseFloat(priceEl.value);
    const yieldCount = parseInt(yieldEl.value, 10);

    if (!name || isNaN(rawPrice) || rawPrice <= 0 || isNaN(yieldCount) || yieldCount < 1) {
        showToast('Verifica que los datos editados sean válidos.', 'error');
        return;
    }

    const priceUSD = state.currency === 'USD' ? rawPrice : (rawPrice / state.exchangeRate);

    state.materials = state.materials.map((m) =>
        m.id === id ? { ...m, name, priceUSD, yieldCount } : m
    );
    state.editingId = null;
    saveState();
    renderAll();
    showToast('Material actualizado', 'success');
}

// Cargar ejemplo práctico
function loadSampleData() {
    state.materials = [
        { id: generateId(), name: 'Tabla de madera', priceUSD: 20.00, yieldCount: 40 },
        { id: generateId(), name: 'Bote de pintura', priceUSD: 15.00, yieldCount: 100 },
        { id: generateId(), name: 'Pliego de lija', priceUSD: 1.50, yieldCount: 15 },
        { id: generateId(), name: 'Pegamento industrial', priceUSD: 8.00, yieldCount: 80 }
    ];
    state.editingId = null;
    saveState();
    renderAll();
    showToast('Ejemplo de taller cargado', 'success');
}

// Limpiar lista con confirmación en 2 pasos (sin window.confirm)
function handleClearAll() {
    const btn = document.getElementById('btn-clear-all');
    if (!isConfirmingClear) {
        isConfirmingClear = true;
        btn.textContent = '¿Seguro? Haz clic de nuevo';
        btn.classList.remove('bg-rose-50', 'dark:bg-rose-950/60', 'text-rose-600', 'dark:text-rose-400');
        btn.classList.add('bg-rose-600', 'text-white');

        clearConfirmTimeout = setTimeout(() => {
            resetClearButton();
        }, 3500);
    } else {
        clearTimeout(clearConfirmTimeout);
        state.materials = [];
        state.editingId = null;
        saveState();
        renderAll();
        resetClearButton();
        showToast('Lista de materiales vaciada', 'info');
    }
}

function resetClearButton() {
    isConfirmingClear = false;
    const btn = document.getElementById('btn-clear-all');
    if (btn) {
        btn.textContent = 'Limpiar lista';
        btn.classList.add('bg-rose-50', 'dark:bg-rose-950/60', 'text-rose-600', 'dark:text-rose-400');
        btn.classList.remove('bg-rose-600', 'text-white');
    }
}

// ==========================================
// 5. CÁLCULOS Y RENDERIZADO PRINCIPAL
// ==========================================
function calculateMetrics() {
    let totalUnitCostUSD = 0;
    let totalInitialInvestmentUSD = 0;
    let bottleneck = null;

    const enrichedMaterials = state.materials.map((mat) => {
        const unitCostUSD = mat.priceUSD / mat.yieldCount;
        totalUnitCostUSD += unitCostUSD;
        totalInitialInvestmentUSD += mat.priceUSD;

        if (!bottleneck || mat.yieldCount < bottleneck.yieldCount) {
            bottleneck = mat;
        }

        return {
            ...mat,
            unitCostUSD
        };
    });

    // Calcular porcentaje de impacto de cada material en el costo unitario
    enrichedMaterials.forEach((mat) => {
        mat.sharePercent = totalUnitCostUSD > 0 ? (mat.unitCostUSD / totalUnitCostUSD) * 100 : 0;
    });

    return {
        enrichedMaterials,
        totalUnitCostUSD,
        totalInitialInvestmentUSD,
        bottleneck
    };
}

function renderAll() {
    const metrics = calculateMetrics();
    renderMaterialsList(metrics);
    renderSummaryPanel(metrics);
}

function renderMaterialsList(metrics = calculateMetrics()) {
    const listEl = document.getElementById('materials-list');
    const countBadge = document.getElementById('materials-count-badge');
    const clearBtn = document.getElementById('btn-clear-all');

    countBadge.textContent = state.materials.length;

    if (state.materials.length === 0) {
        clearBtn.classList.add('hidden');
        listEl.innerHTML = `
            <div class="text-center py-8 sm:py-10 px-4 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-950/50">
                <svg class="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2.5" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"></path>
                </svg>
                <p class="text-sm font-semibold text-slate-600 dark:text-slate-300">Aún no has agregado materiales</p>
                <p class="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-xs mx-auto">
                    Añade los insumos arriba o presiona <strong>"Cargar ejemplo"</strong> para ver cómo se calcula el costo por pieza.
                </p>
            </div>
        `;
        return;
    }

    clearBtn.classList.remove('hidden');

    listEl.innerHTML = metrics.enrichedMaterials.map((mat) => {
        // Modo Edición Inline
        if (state.editingId === mat.id) {
            const currentInputPrice = state.currency === 'USD'
                ? mat.priceUSD.toFixed(2)
                : (mat.priceUSD * state.exchangeRate).toFixed(2);

            return `
                <div class="p-3.5 sm:p-4 rounded-xl border-2 border-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20 fade-in space-y-3" data-edit-id="${mat.id}">
                    <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <div class="sm:col-span-5">
                            <label for="edit-name-${mat.id}" class="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Material</label>
                            <input type="text" id="edit-name-${mat.id}" value="${escapeHTML(mat.name)}" class="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-medium focus:outline-none focus:border-emerald-600">
                        </div>
                        <div class="grid grid-cols-2 sm:grid-cols-7 sm:col-span-7 gap-2.5">
                            <div class="sm:col-span-4">
                                <label for="edit-price-${mat.id}" class="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Precio (${state.currency === 'USD' ? '$' : 'Bs.'})</label>
                                <input type="number" step="0.01" min="0.01" inputmode="decimal" id="edit-price-${mat.id}" value="${currentInputPrice}" class="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-semibold focus:outline-none focus:border-emerald-600">
                            </div>
                            <div class="sm:col-span-3">
                                <label for="edit-yield-${mat.id}" class="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Piezas</label>
                                <input type="number" step="1" min="1" inputmode="numeric" id="edit-yield-${mat.id}" value="${mat.yieldCount}" class="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-semibold focus:outline-none focus:border-emerald-600">
                            </div>
                        </div>
                    </div>
                    <div class="flex justify-end gap-2">
                        <button type="button" data-action="cancel-edit" class="px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer">
                            Cancelar
                        </button>
                        <button type="button" data-action="save-edit" data-id="${mat.id}" class="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer">
                            Guardar cambios
                        </button>
                    </div>
                </div>
            `;
        }

        // Modo Visualización Normal
        const isBottleneck = metrics.bottleneck && metrics.bottleneck.id === mat.id && state.materials.length > 1;
        const pct = Math.round(mat.sharePercent);

        return `
            <div class="group p-3.5 sm:p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/60 transition-all fade-in">
                <div class="flex items-start justify-between gap-3">
                    <!-- Info Izquierda -->
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2 flex-wrap">
                            <h3 class="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">${escapeHTML(mat.name)}</h3>
                            ${isBottleneck ? `<span class="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">Limitante</span>` : ''}
                        </div>

                        <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                            <span>Precio: <strong class="text-slate-700 dark:text-slate-200">${formatPrimary(mat.priceUSD)}</strong></span>
                            <span class="text-slate-300 dark:text-slate-700">•</span>
                            <span>Rinde: <strong class="text-slate-700 dark:text-slate-200">${mat.yieldCount} ${mat.yieldCount === 1 ? 'pieza' : 'piezas'}</strong></span>
                        </div>
                    </div>

                    <!-- Costo Unitario Derecha -->
                    <div class="text-right shrink-0">
                        <div class="text-sm sm:text-base font-extrabold text-emerald-700 dark:text-emerald-400">
                            ${formatPrimary(mat.unitCostUSD)}
                            <span class="text-[10px] font-normal text-slate-400 dark:text-slate-500">/pza</span>
                        </div>
                        <div class="text-[11px] text-slate-400 dark:text-slate-500">
                            ${formatSecondary(mat.unitCostUSD)}
                        </div>
                    </div>
                </div>

                <!-- Barra de participación + Botones de acción -->
                <div class="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                    <div class="flex-1 min-w-[140px] flex items-center gap-2.5">
                        <div class="w-full max-w-[130px] h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div class="h-full bg-emerald-500 rounded-full transition-all duration-300" style="width: ${pct}%"></div>
                        </div>
                        <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">${pct}% del costo</span>
                    </div>

                    <div class="flex items-center gap-1">
                        <button 
                            type="button" 
                            data-action="start-edit" 
                            data-id="${mat.id}"
                            title="Editar material"
                            aria-label="Editar ${escapeHTML(mat.name)}"
                            class="p-2 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                        >
                            <svg class="w-4 h-4 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path>
                            </svg>
                        </button>
                        <button 
                            type="button" 
                            data-action="delete" 
                            data-id="${mat.id}"
                            title="Eliminar material"
                            aria-label="Eliminar ${escapeHTML(mat.name)}"
                            class="p-2 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer"
                        >
                            <svg class="w-4 h-4 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                            </svg>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function renderSummaryPanel(metrics) {
    const { totalUnitCostUSD, totalInitialInvestmentUSD, bottleneck } = metrics;

    // Costo Unitario Principal
    document.getElementById('total-unit-primary').textContent = formatPrimary(totalUnitCostUSD);
    document.getElementById('total-unit-secondary').textContent = `Equivalente: ${formatSecondary(totalUnitCostUSD)}`;

    // Inversión inicial y Cuello de botella
    document.getElementById('total-initial-investment').textContent = formatPrimary(totalInitialInvestmentUSD);

    const bottleneckPiecesEl = document.getElementById('bottleneck-pieces');
    const bottleneckNameEl = document.getElementById('bottleneck-name');
    const bottleneckInsightEl = document.getElementById('bottleneck-insight');

    if (bottleneck) {
        bottleneckPiecesEl.textContent = `${bottleneck.yieldCount} ${bottleneck.yieldCount === 1 ? 'pieza' : 'piezas'}`;
        bottleneckNameEl.textContent = `Limitado por: ${bottleneck.name}`;

        if (state.materials.length > 1) {
            bottleneckInsightEl.classList.remove('hidden');
            bottleneckInsightEl.innerHTML = `
                💡 <strong>Dato clave de producción:</strong> Al comprar 1 unidad de cada material (${formatPrimary(totalInitialInvestmentUSD)}), podrás fabricar hasta <strong>${bottleneck.yieldCount} piezas</strong> antes de que se agote <em>${escapeHTML(bottleneck.name)}</em>, quedándote material sobrante de los demás insumos.
            `;
        } else {
            bottleneckInsightEl.classList.add('hidden');
        }
    } else {
        bottleneckPiecesEl.textContent = '0 piezas';
        bottleneckNameEl.textContent = 'Sin materiales aún';
        bottleneckInsightEl.classList.add('hidden');
    }

    // Simulador de Venta y Lotes
    const marginMultiplier = 1 + (state.profitMargin / 100);
    const suggestedUnitPriceUSD = totalUnitCostUSD * marginMultiplier;
    const unitProfitUSD = suggestedUnitPriceUSD - totalUnitCostUSD;

    document.getElementById('profit-margin-label').textContent = `${state.profitMargin}%`;
    document.getElementById('suggested-price-primary').textContent = formatPrimary(suggestedUnitPriceUSD);
    document.getElementById('suggested-price-secondary').textContent = formatSecondary(suggestedUnitPriceUSD);
    document.getElementById('unit-profit-badge').textContent = `Ganancia: ${formatPrimary(unitProfitUSD)}`;

    // Lote
    const qty = Math.max(1, state.batchQty);
    const batchCostUSD = totalUnitCostUSD * qty;
    const batchRevenueUSD = suggestedUnitPriceUSD * qty;

    document.getElementById('batch-cost-primary').textContent = formatPrimary(batchCostUSD);
    document.getElementById('batch-cost-secondary').textContent = formatSecondary(batchCostUSD);
    document.getElementById('batch-revenue-primary').textContent = formatPrimary(batchRevenueUSD);
    document.getElementById('batch-revenue-secondary').textContent = formatSecondary(batchRevenueUSD);
}

// ==========================================
// 6. COPIAR PRESUPUESTO AL PORTAPAPELES
// ==========================================
async function copySummaryToClipboard() {
    if (state.materials.length === 0) {
        showToast('Agrega al menos un material antes de copiar.', 'error');
        return;
    }

    const metrics = calculateMetrics();
    const marginMultiplier = 1 + (state.profitMargin / 100);
    const suggestedUnitUSD = metrics.totalUnitCostUSD * marginMultiplier;

    const lines = [
        '📋 *ESTRUCTURA DE COSTOS POR PIEZA*',
        `Tasa de cambio: 1$ = ${state.exchangeRate.toFixed(2)} Bs.`,
        '----------------------------------'
    ];

    metrics.enrichedMaterials.forEach((m) => {
        lines.push(`• ${m.name}: ${formatPrimary(m.unitCostUSD)}/pza (${formatPrimary(m.priceUSD)} ÷ ${m.yieldCount} pzas)`);
    });

    lines.push('----------------------------------');
    lines.push(`✅ *COSTO BASE POR PIEZA:* ${formatUSD(metrics.totalUnitCostUSD)} (${formatVES(metrics.totalUnitCostUSD)})`);
    lines.push(`🏷️ *PRECIO VENTA SUGERIDO (+${state.profitMargin}%):* ${formatUSD(suggestedUnitUSD)} (${formatVES(suggestedUnitUSD)})`);
    lines.push(`📦 *Inversión kit inicial:* ${formatPrimary(metrics.totalInitialInvestmentUSD)} (Rinde mínimo ${metrics.bottleneck.yieldCount} piezas)`);

    const textToCopy = lines.join('\n');

    if (navigator.clipboard && window.isSecureContext) {
        try {
            await navigator.clipboard.writeText(textToCopy);
            showToast('¡Resumen copiado al portapapeles!', 'success');
            return;
        } catch (err) {
            // Continuar al fallback
        }
    }

    // Fallback compatible con iframes y contextos no seguros
    const tempTextArea = document.createElement('textarea');
    tempTextArea.value = textToCopy;
    tempTextArea.style.position = 'fixed';
    tempTextArea.style.left = '-9999px';
    document.body.appendChild(tempTextArea);
    tempTextArea.select();

    try {
        document.execCommand('copy');
        showToast('¡Resumen copiado al portapapeles!', 'success');
    } catch (err) {
        showToast('No se pudo copiar el texto.', 'error');
    } finally {
        document.body.removeChild(tempTextArea);
    }
}

// ==========================================
// 7. INICIALIZACIÓN DE LISTENERS
// ==========================================
window.addEventListener('DOMContentLoaded', () => {
    loadState();
    applyTheme();

    // Sincronizar inputs de controles con el estado cargado
    const rateInput = document.getElementById('exchange-rate-input');
    const marginRange = document.getElementById('profit-margin-range');
    const batchInput = document.getElementById('batch-qty-input');

    rateInput.value = state.exchangeRate;
    marginRange.value = state.profitMargin;
    batchInput.value = state.batchQty;

    // Botones de cabecera y acciones principales
    document.getElementById('btn-currency-usd').addEventListener('click', () => setCurrency('USD'));
    document.getElementById('btn-currency-ves').addEventListener('click', () => setCurrency('VES'));
    document.getElementById('btn-theme-toggle').addEventListener('click', toggleTheme);
    document.getElementById('btn-load-sample').addEventListener('click', loadSampleData);
    document.getElementById('btn-clear-all').addEventListener('click', handleClearAll);
    document.getElementById('btn-copy-summary').addEventListener('click', copySummaryToClipboard);

    // Formulario de materiales
    document.getElementById('material-form').addEventListener('submit', handleAddMaterial);
    document.getElementById('mat-price').addEventListener('input', updateLiveInputPreview);
    document.getElementById('mat-yield').addEventListener('input', updateLiveInputPreview);

    // Delegación de eventos para tarjetas de materiales (editar, guardar, cancelar, eliminar)
    const materialsList = document.getElementById('materials-list');
    materialsList.addEventListener('click', (e) => {
        const actionBtn = e.target.closest('[data-action]');
        if (!actionBtn) return;

        const action = actionBtn.dataset.action;
        const id = actionBtn.dataset.id;

        if (action === 'start-edit' && id) startEditMaterial(id);
        else if (action === 'cancel-edit') cancelEditMaterial();
        else if (action === 'save-edit' && id) saveEditMaterial(id);
        else if (action === 'delete' && id) deleteMaterial(id);
    });

    materialsList.addEventListener('keydown', (e) => {
        const editCard = e.target.closest('[data-edit-id]');
        if (!editCard) return;

        if (e.key === 'Enter') {
            e.preventDefault();
            saveEditMaterial(editCard.dataset.editId);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            cancelEditMaterial();
        }
    });

    // Eventos en tiempo real para tasa, margen y lote
    rateInput.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (!isNaN(val) && val > 0) {
            state.exchangeRate = val;
            saveState();
            updateLiveInputPreview();
            renderAll();
        }
    });

    marginRange.addEventListener('input', (e) => {
        state.profitMargin = parseInt(e.target.value, 10) || 0;
        saveState();
        renderSummaryPanel(calculateMetrics());
    });

    batchInput.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        state.batchQty = (!isNaN(val) && val >= 1) ? val : 1;
        saveState();
        renderSummaryPanel(calculateMetrics());
    });

    // Renderizado inicial
    updateCurrencyUI();
    updateLiveInputPreview();
    renderAll();
});
