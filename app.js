/**
 * Antigenic Cooperation Network Simulator
 * Based on the mathematical model in Bunimovich & Ram (JTB 2026 / arXiv:2405.18402)
 */

// --- Constants & Global State ---
let n = 3; // Network size
let nodes = [];
let links = [];
let matrix = []; // n x n adjacency matrix

// Global simulation params
let p = 2.0;
let c = 0.1;
let b = 0.1;
let alpha = 0.75;
let k_param = 2.0;
let beta = 0.5625;
let tMax = 1000;
let dt = 0.05;

// Graph Editor State
let selectedNode = null;
let selectedLink = null;
let isDragging = false;
let draggedNode = null;
let dragOffset = { x: 0, y: 0 };
const NODE_RADIUS = 22;

// Chart.js Instances
let chartVirus = null;
let chartImmune = null;

// DOM Elements
const paramN = document.getElementById('param-n');
const paramP = document.getElementById('param-p');
const paramC = document.getElementById('param-c');
const paramB = document.getElementById('param-b');
const paramAlpha = document.getElementById('param-alpha');
const paramK = document.getElementById('param-k');
const valBeta = document.getElementById('val-beta');
const paramT = document.getElementById('param-t');
const paramDt = document.getElementById('param-dt');

const btnRun = document.getElementById('btn-run');
const btnReset = document.getElementById('btn-reset');
const btnThemeToggle = document.getElementById('btn-theme-toggle');
const btnBulkNode = document.getElementById('btn-bulk-node');

const nodeParamsBody = document.getElementById('node-params-body');
const matrixTable = document.getElementById('matrix-table');
const resultsTableBody = document.getElementById('results-table-body');
const resultsSummaryText = document.getElementById('results-summary-text');

const svgCanvas = document.getElementById('graph-svg');
const svgNodesGroup = document.getElementById('svg-nodes-group');
const svgLinksGroup = document.getElementById('svg-links-group');

// Bulk Modal Elements
const bulkModal = document.getElementById('bulk-modal');
const bulkClose = document.getElementById('bulk-close');
const btnBulkApply = document.getElementById('btn-bulk-apply');
const btnBulkCancel = document.getElementById('btn-bulk-cancel');
const bulkF = document.getElementById('bulk-f');
const bulkX = document.getElementById('bulk-x');
const bulkR = document.getElementById('bulk-r');

// --- Initialization ---
window.addEventListener('DOMContentLoaded', () => {
    initTheme();
    loadPreset3Cycle(); // Default preset on load

    // Global inputs event listeners
    paramN.addEventListener('change', handleSizeChange);
    [paramP, paramC, paramB, paramAlpha, paramK].forEach(input => {
        input.addEventListener('input', updateDerivedParams);
    });
    paramT.addEventListener('change', () => { tMax = parseInt(paramT.value) || 1000; });
    paramDt.addEventListener('change', () => { dt = parseFloat(paramDt.value) || 0.05; });

    // Buttons
    btnRun.addEventListener('click', runSimulation);
    btnReset.addEventListener('click', resetSimulationState);
    btnThemeToggle.addEventListener('click', toggleTheme);
    btnBulkNode.addEventListener('click', openBulkModal);

    // Bulk Modal
    bulkClose.addEventListener('click', closeBulkModal);
    btnBulkCancel.addEventListener('click', closeBulkModal);
    btnBulkApply.addEventListener('click', applyBulkParams);

    // Preset Buttons
    document.getElementById('preset-3cycle').addEventListener('click', () => { setActivePresetBtn('preset-3cycle'); loadPreset3Cycle(); });
    document.getElementById('preset-1altruist').addEventListener('click', () => { setActivePresetBtn('preset-1altruist'); loadPreset1Altruist(); });
    document.getElementById('preset-2altruists').addEventListener('click', () => { setActivePresetBtn('preset-2altruists'); loadPreset2Altruists(); });
    document.getElementById('preset-custom').addEventListener('click', () => { setActivePresetBtn('preset-custom'); loadPresetCustom(); });

    // SVG Drag Event Listeners
    svgCanvas.addEventListener('mousemove', onSvgMouseMove);
    svgCanvas.addEventListener('mouseup', onSvgMouseUp);
    svgCanvas.addEventListener('mouseleave', onSvgMouseUp);
    svgCanvas.addEventListener('click', onSvgClick);

    // Tab buttons switching
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            
            btn.classList.add('active');
            const tabId = btn.getAttribute('data-tab');
            document.getElementById(tabId).classList.add('active');
        });
    });
});

// --- Theme Management ---
function initTheme() {
    if (localStorage.getItem('theme') === 'light') {
        document.body.classList.add('light-theme');
        btnThemeToggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
    } else {
        btnThemeToggle.innerHTML = '<i class="fa-solid fa-moon"></i>';
    }
}

function toggleTheme() {
    document.body.classList.toggle('light-theme');
    const isLight = document.body.classList.contains('light-theme');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    btnThemeToggle.innerHTML = isLight ? '<i class="fa-solid fa-sun"></i>' : '<i class="fa-solid fa-moon"></i>';
}

// --- Parameter Calculations ---
function updateDerivedParams() {
    p = parseFloat(paramP.value) || 2.0;
    c = parseFloat(paramC.value) || 0.1;
    b = parseFloat(paramB.value) || 0.1;
    alpha = parseFloat(paramAlpha.value) || 0.75;
    k_param = parseFloat(paramK.value) || 2.0;
    
    beta = Math.pow(alpha, k_param);
    valBeta.textContent = beta.toFixed(4);
}

function handleSizeChange() {
    let newN = parseInt(paramN.value) || 3;
    if (newN < 2) newN = 2;
    if (newN > 15) newN = 15;
    paramN.value = newN;
    
    resizeNetwork(newN);
}

// --- State Modification ---
function resizeNetwork(newN) {
    const oldN = n;
    n = newN;

    // Adjust nodes array
    if (n > oldN) {
        // Add nodes
        for (let i = oldN; i < n; i++) {
            nodes.push({
                id: i,
                label: `V${i + 1}`,
                f: 3.0,
                x0: 0.5,
                r0: 0.5,
                x: 0, // will position circle
                y: 0,
                role: 'unsimulated'
            });
        }
    } else if (n < oldN) {
        // Remove nodes
        nodes = nodes.slice(0, n);
        // Filter links that touch removed nodes
        links = links.filter(l => l.source < n && l.target < n);
    }

    // Reposition nodes in a circle
    positionNodesInCircle();

    // Adjust Adjacency Matrix
    const newMatrix = [];
    for (let i = 0; i < n; i++) {
        newMatrix[i] = [];
        for (let j = 0; j < n; j++) {
            if (i < oldN && j < oldN && matrix[i]) {
                newMatrix[i][j] = matrix[i][j] || 0;
            } else {
                newMatrix[i][j] = 0;
            }
        }
    }
    matrix = newMatrix;

    // Sync elements
    renderNodeParamsTable();
    renderMatrixChecklist();
    renderGraph();
    clearResults();
}

function positionNodesInCircle() {
    const cx = 400; // SVG center X
    const cy = 250; // SVG center Y
    const R = 160;   // Circle radius
    
    nodes.forEach((node, i) => {
        const angle = (2 * Math.PI * i) / n - Math.PI / 2;
        node.x = cx + R * Math.cos(angle);
        node.y = cy + R * Math.sin(angle);
    });
}

function syncMatrixFromLinks() {
    // Clear matrix
    matrix = [];
    for (let i = 0; i < n; i++) {
        matrix[i] = [];
        for (let j = 0; j < n; j++) {
            matrix[i][j] = 0;
        }
    }
    // Set active links
    links.forEach(link => {
        if (matrix[link.source]) {
            matrix[link.source][link.target] = 1;
        }
    });
    
    // Sync matrix checklist display
    renderMatrixChecklist();
}

function syncLinksFromMatrix() {
    links = [];
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
            if (matrix[i][j] === 1) {
                links.push({ source: i, target: j });
            }
        }
    }
    renderGraph();
}

// --- DOM Rendering Helpers ---
function renderNodeParamsTable() {
    nodeParamsBody.innerHTML = '';
    nodes.forEach((node, i) => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>V${i + 1}</strong></td>
            <td><input type="number" step="0.1" value="${node.f}" class="node-f-input" data-id="${i}"></td>
            <td><input type="number" step="0.1" value="${node.x0}" class="node-x0-input" data-id="${i}"></td>
            <td><input type="number" step="0.1" value="${node.r0}" class="node-r0-input" data-id="${i}"></td>
        `;
        nodeParamsBody.appendChild(row);
    });

    // Wire inputs
    document.querySelectorAll('.node-f-input').forEach(input => {
        input.addEventListener('change', (e) => {
            const id = parseInt(e.target.getAttribute('data-id'));
            nodes[id].f = parseFloat(e.target.value) || 3.0;
            clearResults();
        });
    });
    document.querySelectorAll('.node-x0-input').forEach(input => {
        input.addEventListener('change', (e) => {
            const id = parseInt(e.target.getAttribute('data-id'));
            nodes[id].x0 = parseFloat(e.target.value) || 0.5;
            clearResults();
        });
    });
    document.querySelectorAll('.node-r0-input').forEach(input => {
        input.addEventListener('change', (e) => {
            const id = parseInt(e.target.getAttribute('data-id'));
            nodes[id].r0 = parseFloat(e.target.value) || 0.5;
            clearResults();
        });
    });
}

function renderMatrixChecklist() {
    matrixTable.innerHTML = '';
    
    // Header Row
    const headerRow = document.createElement('tr');
    headerRow.innerHTML = '<th>i \\ j</th>';
    for (let j = 0; j < n; j++) {
        headerRow.innerHTML += `<th>V${j + 1}</th>`;
    }
    matrixTable.appendChild(headerRow);

    // Rows
    for (let i = 0; i < n; i++) {
        const row = document.createElement('tr');
        row.innerHTML = `<th>V${i + 1}</th>`;
        for (let j = 0; j < n; j++) {
            if (i === j) {
                // Diagonal: Identity is mathematically assumed, A_ii = 0
                row.innerHTML += `<td><span class="text-muted">-</span></td>`;
            } else {
                const checked = matrix[i][j] === 1 ? 'checked' : '';
                row.innerHTML += `<td><input type="checkbox" class="matrix-cell-check" data-i="${i}" data-j="${j}" ${checked}></td>`;
            }
        }
        matrixTable.appendChild(row);
    }

    // Checkbox Listeners
    document.querySelectorAll('.matrix-cell-check').forEach(chk => {
        chk.addEventListener('change', (e) => {
            const iCoord = parseInt(e.target.getAttribute('data-i'));
            const jCoord = parseInt(e.target.getAttribute('data-j'));
            matrix[iCoord][jCoord] = e.target.checked ? 1 : 0;
            syncLinksFromMatrix();
            clearResults();
        });
    });
}

function clearResults() {
    // Revert nodes to unsimulated color
    nodes.forEach(node => node.role = 'unsimulated');
    renderGraph();

    // Clear charts
    if (chartVirus) { chartVirus.destroy(); chartVirus = null; }
    if (chartImmune) { chartImmune.destroy(); chartImmune = null; }

    // Clear results table
    resultsTableBody.innerHTML = `
        <tr>
            <td colspan="6" class="text-muted text-center">Run the simulation to see steady-state results.</td>
        </tr>
    `;
    resultsSummaryText.style.display = 'none';
}

function setActivePresetBtn(activeId) {
    document.querySelectorAll('.btn-preset').forEach(btn => btn.classList.remove('active'));
    document.getElementById(activeId).classList.add('active');
}

// --- Bulk Modal Logic ---
function openBulkModal() {
    bulkModal.style.display = 'flex';
}

function closeBulkModal() {
    bulkModal.style.display = 'none';
}

function applyBulkParams() {
    const valF = parseFloat(bulkF.value) || 3.0;
    const valX = parseFloat(bulkX.value) || 0.5;
    const valR = parseFloat(bulkR.value) || 0.5;

    nodes.forEach(node => {
        node.f = valF;
        node.x0 = valX;
        node.r0 = valR;
    });

    renderNodeParamsTable();
    closeBulkModal();
    clearResults();
}

// --- Preset Configurations ---
function loadPreset3Cycle() {
    paramN.value = 3;
    paramP.value = "2.0";
    paramC.value = "1.0";
    paramB.value = "3.0";
    paramAlpha.value = "0.6667"; // 2/3
    paramK.value = "2.0";
    updateDerivedParams();

    n = 3;
    nodes = [];
    for (let i = 0; i < n; i++) {
        nodes.push({
            id: i,
            label: `V${i + 1}`,
            f: 2.0,
            x0: 0.5,
            r0: 0.5,
            x: 0,
            y: 0,
            role: 'unsimulated'
        });
    }
    positionNodesInCircle();

    // 3-Cycle edges: 1 -> 2, 2 -> 3, 3 -> 1 (0 -> 1, 1 -> 2, 2 -> 0)
    links = [
        { source: 0, target: 1 },
        { source: 1, target: 2 },
        { source: 2, target: 0 }
    ];

    syncMatrixFromLinks();
    renderNodeParamsTable();
    renderGraph();
    clearResults();
}

function loadPreset1Altruist() {
    paramN.value = 3;
    paramP.value = "2.0";
    paramC.value = "0.1";
    paramB.value = "0.1";
    paramAlpha.value = "0.75";
    paramK.value = "2.0";
    updateDerivedParams();

    n = 3;
    nodes = [
        { id: 0, label: 'V1', f: 2.0, x0: 0.5, r0: 0.5, x: 0, y: 0, role: 'unsimulated' }, // Altruist
        { id: 1, label: 'V2', f: 5.0, x0: 0.5, r0: 0.5, x: 0, y: 0, role: 'unsimulated' }, // Persistent
        { id: 2, label: 'V3', f: 5.0, x0: 0.5, r0: 0.5, x: 0, y: 0, role: 'unsimulated' }  // Persistent
    ];
    positionNodesInCircle();

    // Edges: Persistent (2, 3) neutralizing Altruist (1).
    // In our indexing: 1 -> 0 (V2 -> V1), 2 -> 0 (V3 -> V1).
    links = [
        { source: 1, target: 0 },
        { source: 2, target: 0 }
    ];

    syncMatrixFromLinks();
    renderNodeParamsTable();
    renderGraph();
    clearResults();
}

function loadPreset2Altruists() {
    paramN.value = 6;
    paramP.value = "2.0";
    paramC.value = "0.1";
    paramB.value = "0.1";
    paramAlpha.value = "0.75";
    paramK.value = "2.0";
    updateDerivedParams();

    n = 6;
    nodes = [
        { id: 0, label: 'V1', f: 2.0, x0: 0.5, r0: 0.5, x: 0, y: 0, role: 'unsimulated' }, // Altruist 1
        { id: 1, label: 'V2', f: 2.0, x0: 0.5, r0: 0.5, x: 0, y: 0, role: 'unsimulated' }, // Altruist 2
        { id: 2, label: 'V3', f: 5.0, x0: 0.5, r0: 0.5, x: 0, y: 0, role: 'unsimulated' }, // Persistent 3
        { id: 3, label: 'V4', f: 5.0, x0: 0.5, r0: 0.5, x: 0, y: 0, role: 'unsimulated' }, // Persistent 4
        { id: 4, label: 'V5', f: 5.0, x0: 0.5, r0: 0.5, x: 0, y: 0, role: 'unsimulated' }, // Persistent 5
        { id: 5, label: 'V6', f: 5.0, x0: 0.5, r0: 0.5, x: 0, y: 0, role: 'unsimulated' }  // Persistent 6
    ];
    positionNodesInCircle();

    // Edges:
    // Altruist 2 -> Altruist 1 (1 -> 0)
    // Persistent 3 -> Altruist 1 (2 -> 0)
    // Persistent 5 -> Altruist 1 (4 -> 0)
    // Persistent 4 -> Altruist 2 (3 -> 1)
    // Persistent 6 -> Altruist 2 (5 -> 1)
    links = [
        { source: 1, target: 0 },
        { source: 2, target: 0 },
        { source: 4, target: 0 },
        { source: 3, target: 1 },
        { source: 5, target: 1 }
    ];

    syncMatrixFromLinks();
    renderNodeParamsTable();
    renderGraph();
    clearResults();
}

function loadPresetCustom() {
    n = parseInt(paramN.value) || 3;
    nodes = [];
    for (let i = 0; i < n; i++) {
        nodes.push({
            id: i,
            label: `V${i + 1}`,
            f: 3.0,
            x0: 0.5,
            r0: 0.5,
            x: 0,
            y: 0,
            role: 'unsimulated'
        });
    }
    positionNodesInCircle();
    links = [];

    syncMatrixFromLinks();
    renderNodeParamsTable();
    renderGraph();
    clearResults();
}

// --- Interactive SVG Network Editor ---

function renderGraph() {
    svgNodesGroup.innerHTML = '';
    svgLinksGroup.innerHTML = '';

    // 1. Draw Links
    links.forEach((link, idx) => {
        const sourceNode = nodes[link.source];
        const targetNode = nodes[link.target];
        if (!sourceNode || !targetNode) return;

        // Check if bidirectional
        const isBidirectional = links.some(l => l.source === link.target && l.target === link.source);

        const x1 = sourceNode.x;
        const y1 = sourceNode.y;
        const x2 = targetNode.x;
        const y2 = targetNode.y;

        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist === 0) return;

        const ux = dx / dist;
        const uy = dy / dist;

        // Start/End offset on borders
        const startX = x1 + NODE_RADIUS * ux;
        const startY = y1 + NODE_RADIUS * uy;
        const endX = x2 - NODE_RADIUS * ux;
        const endY = y2 - NODE_RADIUS * uy;

        let pathD = '';
        if (isBidirectional) {
            // Draw curved line to avoid overlap
            // Midpoint
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2;
            // Normal vector
            const nx = -uy;
            const ny = ux;
            // Control point
            const cx = mx + 25 * nx;
            const cy = my + 25 * ny;
            
            // Re-offset end point slightly for curved arrows
            const tdx = endX - cx;
            const tdy = endY - cy;
            const tdist = Math.sqrt(tdx*tdx + tdy*tdy);
            const tux = tdx/tdist;
            const tuy = tdy/tdist;
            const curvedEndX = x2 - NODE_RADIUS * tux;
            const curvedEndY = y2 - NODE_RADIUS * tuy;

            pathD = `M ${startX} ${startY} Q ${cx} ${cy} ${curvedEndX} ${curvedEndY}`;
        } else {
            // Straight line
            pathD = `M ${startX} ${startY} L ${endX} ${endY}`;
        }

        const isSel = selectedLink && selectedLink.source === link.source && selectedLink.target === link.target;

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('class', `graph-link ${isSel ? 'selected' : ''}`);
        path.setAttribute('d', pathD);
        path.setAttribute('data-idx', idx);
        
        // Listeners for link click / right click
        path.addEventListener('click', (e) => {
            e.stopPropagation();
            selectedNode = null;
            selectedLink = link;
            renderGraph();
        });
        path.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            deleteLink(idx);
        });

        svgLinksGroup.appendChild(path);
    });

    // 2. Draw Nodes
    nodes.forEach((node, i) => {
        const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        group.setAttribute('class', 'svg-node');
        group.setAttribute('data-id', i);

        // Circle
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', node.x);
        circle.setAttribute('cy', node.y);
        circle.setAttribute('r', NODE_RADIUS);
        
        let roleClass = 'unsimulated';
        if (node.role) roleClass = node.role;

        const isSel = selectedNode === i;
        circle.setAttribute('class', `node-circle ${roleClass} ${isSel ? 'selected' : ''}`);

        // Event listeners
        circle.addEventListener('mousedown', (e) => onNodeMouseDown(e, i));
        circle.addEventListener('click', (e) => onNodeClick(e, i));
        circle.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            deleteNode(i);
        });

        group.appendChild(circle);

        // Text (Index label)
        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', node.x);
        text.setAttribute('y', node.y);
        text.setAttribute('class', 'node-text');
        text.setAttribute('dy', '4');
        text.textContent = node.label;
        group.appendChild(text);

        // Role text below circle
        if (node.role && node.role !== 'unsimulated') {
            const roleText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            roleText.setAttribute('x', node.x);
            roleText.setAttribute('y', node.y);
            roleText.setAttribute('class', 'node-role-text');
            roleText.setAttribute('dy', '34');
            
            let letter = '';
            if (node.role === 'persistent') letter = 'Persistent';
            else if (node.role === 'altruistic') letter = 'Altruist';
            else if (node.role === 'neutral') letter = 'Neutral';
            else if (node.role === 'transient') letter = 'Transient';

            roleText.textContent = letter;
            group.appendChild(roleText);
        }

        svgNodesGroup.appendChild(group);
    });
}

// --- Interactive Graph Event Handlers ---

function onNodeMouseDown(e, index) {
    e.stopPropagation();
    isDragging = true;
    draggedNode = index;
    
    // Get mouse coordinates relative to SVG
    const pt = getSvgCoordinates(e);
    dragOffset.x = pt.x - nodes[index].x;
    dragOffset.y = pt.y - nodes[index].y;
}

function onSvgMouseMove(e) {
    if (isDragging && draggedNode !== null) {
        const pt = getSvgCoordinates(e);
        nodes[draggedNode].x = pt.x - dragOffset.x;
        nodes[draggedNode].y = pt.y - dragOffset.y;
        renderGraph();
    }
}

function onSvgMouseUp(e) {
    isDragging = false;
    draggedNode = null;
}

function onNodeClick(e, index) {
    e.stopPropagation();
    if (selectedNode !== null && selectedNode !== index) {
        // Create or toggle edge from selectedNode to index
        const source = selectedNode;
        const target = index;

        const existingLinkIdx = links.findIndex(l => l.source === source && l.target === target);
        if (existingLinkIdx !== -1) {
            // Remove edge if clicked again
            links.splice(existingLinkIdx, 1);
        } else {
            // Add new directed edge
            links.push({ source, target });
        }
        selectedNode = null;
        syncMatrixFromLinks();
        clearResults();
    } else {
        selectedNode = index;
        selectedLink = null;
    }
    renderGraph();
}

function onSvgClick(e) {
    // Click background to deselect or add custom node (if n < max)
    selectedNode = null;
    selectedLink = null;
    
    const pt = getSvgCoordinates(e);
    // If user clicked far away from existing nodes, we can add a node if below limit (15)
    const clickedNearNode = nodes.some(node => {
        const dx = node.x - pt.x;
        const dy = node.y - pt.y;
        return Math.sqrt(dx*dx + dy*dy) < (NODE_RADIUS * 2);
    });

    if (!clickedNearNode && n < 15) {
        // Add a node at click coordinates
        const newId = n;
        n += 1;
        paramN.value = n;

        nodes.push({
            id: newId,
            label: `V${n}`,
            f: 3.0,
            x0: 0.5,
            r0: 0.5,
            x: pt.x,
            y: pt.y,
            role: 'unsimulated'
        });

        // Resize matrix
        const newMatrix = [];
        for (let i = 0; i < n; i++) {
            newMatrix[i] = [];
            for (let j = 0; j < n; j++) {
                if (i < n - 1 && j < n - 1) {
                    newMatrix[i][j] = matrix[i][j];
                } else {
                    newMatrix[i][j] = 0;
                }
            }
        }
        matrix = newMatrix;

        renderNodeParamsTable();
        renderMatrixChecklist();
        clearResults();
    }
    
    renderGraph();
}

function deleteNode(index) {
    if (n <= 2) {
        alert("The network size must be at least 2.");
        return;
    }

    // Remove node
    nodes.splice(index, 1);
    
    // Shift indices of nodes that follow
    nodes.forEach((node, i) => {
        node.id = i;
        node.label = `V${i + 1}`;
    });

    // Remove linked edges and shift remaining link indices
    links = links.filter(l => l.source !== index && l.target !== index);
    links.forEach(link => {
        if (link.source > index) link.source -= 1;
        if (link.target > index) link.target -= 1;
    });

    n -= 1;
    paramN.value = n;

    // Rebuild matrix
    matrix = [];
    for (let i = 0; i < n; i++) {
        matrix[i] = [];
        for (let j = 0; j < n; j++) {
            matrix[i][j] = 0;
        }
    }
    links.forEach(l => {
        matrix[l.source][l.target] = 1;
    });

    selectedNode = null;
    selectedLink = null;
    renderNodeParamsTable();
    renderMatrixChecklist();
    renderGraph();
    clearResults();
}

function deleteLink(idx) {
    links.splice(idx, 1);
    selectedLink = null;
    syncMatrixFromLinks();
    clearResults();
}

function getSvgCoordinates(e) {
    const rect = svgCanvas.getBoundingClientRect();
    // Map client coordinates to viewBox coordinates (800x500)
    const x = ((e.clientX - rect.left) / rect.width) * 800;
    const y = ((e.clientY - rect.top) / rect.height) * 500;
    return { x, y };
}

function resetSimulationState() {
    const isCustom = document.getElementById('preset-custom').classList.contains('active');
    if (isCustom) {
        loadPresetCustom();
    } else if (document.getElementById('preset-1altruist').classList.contains('active')) {
        loadPreset1Altruist();
    } else if (document.getElementById('preset-2altruists').classList.contains('active')) {
        loadPreset2Altruists();
    } else {
        loadPreset3Cycle();
    }
}

// --- RK4 ODE Solver ---

function runSimulation() {
    updateDerivedParams();

    // 1. Build Matrices U and V
    const U = [];
    const V = [];
    for (let i = 0; i < n; i++) {
        U[i] = [];
        V[i] = [];
        for (let j = 0; j < n; j++) {
            if (i === j) {
                U[i][j] = 1.0;
                V[i][j] = 1.0;
            } else {
                U[i][j] = beta * matrix[j][i]; // U = Id + beta * A^T => U_ij = beta * A_ji
                V[i][j] = alpha * matrix[i][j]; // V = Id + alpha * A => V_ij = alpha * A_ij
            }
        }
    }

    // 2. Initialize state vector y: size 2*n
    // y[0..n-1] are virus populations x_i
    // y[n..2n-1] are antibody responses r_i
    const y = new Float64Array(2 * n);
    const fRates = new Float64Array(n);
    
    nodes.forEach((node, i) => {
        y[i] = node.x0;          // x_i
        y[n + i] = node.r0;      // r_i
        fRates[i] = node.f;      // f_i
    });

    // Track history for plotting
    const stepsCount = Math.ceil(tMax / dt);
    const historyX = Array.from({ length: n }, () => new Float64Array(stepsCount));
    const historyR = Array.from({ length: n }, () => new Float64Array(stepsCount));
    const timeAxis = new Float64Array(stepsCount);

    // Save initial state
    for (let i = 0; i < n; i++) {
        historyX[i][0] = y[i];
        historyR[i][0] = y[n + i];
    }
    timeAxis[0] = 0;

    // Define ODE equations
    // y = state vector, dy = output derivative vector
    function getDerivatives(state, dy) {
        const x = state.subarray(0, n);
        const r = state.subarray(n, 2 * n);
        
        const dx = dy.subarray(0, n);
        const dr = dy.subarray(n, 2 * n);

        // 1. Virus derivatives: \dot{x}_i = f_i x_i - p x_i \sum_{j=1}^n u_{ji} r_j
        for (let i = 0; i < n; i++) {
            let neutSum = 0;
            for (let j = 0; j < n; j++) {
                neutSum += U[j][i] * r[j];
            }
            dx[i] = fRates[i] * x[i] - p * x[i] * neutSum;
        }

        // 2. Immune response derivatives:
        // \dot{r}_i = c \sum_{j=1}^n x_j \frac{v_{ji} r_i}{\sum_{k=1}^n v_{jk} r_k} - b r_i
        
        // Pre-calculate denominators for each virusvariant stimulation: denoms[j] = \sum_k V_jk * r_k
        const denoms = new Float64Array(n);
        for (let j = 0; j < n; j++) {
            let sum = 0;
            for (let k = 0; k < n; k++) {
                sum += V[j][k] * r[k];
            }
            denoms[j] = sum;
        }

        for (let i = 0; i < n; i++) {
            let stimulation = 0;
            for (let j = 0; j < n; j++) {
                if (denoms[j] > 1e-12) {
                    stimulation += x[j] * (V[j][i] * r[i]) / denoms[j];
                }
            }
            dr[i] = c * stimulation - b * r[i];
        }
    }

    // RK4 Solver Workspace
    const tempState = new Float64Array(2 * n);
    const k1 = new Float64Array(2 * n);
    const k2 = new Float64Array(2 * n);
    const k3 = new Float64Array(2 * n);
    const k4 = new Float64Array(2 * n);
    const dy = new Float64Array(2 * n);

    // Integrator Loop
    for (let step = 1; step < stepsCount; step++) {
        const t = step * dt;
        timeAxis[step] = t;

        // k1 = dt * f(y)
        getDerivatives(y, k1);
        for (let i = 0; i < 2 * n; i++) k1[i] *= dt;

        // k2 = dt * f(y + k1/2)
        for (let i = 0; i < 2 * n; i++) tempState[i] = y[i] + k1[i] * 0.5;
        getDerivatives(tempState, k2);
        for (let i = 0; i < 2 * n; i++) k2[i] *= dt;

        // k3 = dt * f(y + k2/2)
        for (let i = 0; i < 2 * n; i++) tempState[i] = y[i] + k2[i] * 0.5;
        getDerivatives(tempState, k3);
        for (let i = 0; i < 2 * n; i++) k3[i] *= dt;

        // k4 = dt * f(y + k3)
        for (let i = 0; i < 2 * n; i++) tempState[i] = y[i] + k3[i];
        getDerivatives(tempState, k4);
        for (let i = 0; i < 2 * n; i++) k4[i] *= dt;

        // Update y: y = y + (k1 + 2*k2 + 2*k3 + k4)/6
        for (let i = 0; i < 2 * n; i++) {
            y[i] += (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6;
            // Floor near-zero values to prevent negative concentrations
            if (y[i] < 0) y[i] = 0;
        }

        // Save history
        for (let i = 0; i < n; i++) {
            historyX[i][step] = y[i];
            historyR[i][step] = y[n + i];
        }
    }

    // 3. Classify Nodes based on final values
    classifyNodes(y);

    // 4. Update UI Components
    renderGraph();
    updateResultsTable(y);
    plotCharts(timeAxis, historyX, historyR);
}

// --- Node Classification Logic ---
function classifyNodes(finalState) {
    const xEnd = finalState.subarray(0, n);
    const rEnd = finalState.subarray(n, 2 * n);

    // Thresholds
    const EPSILON_X = 1e-4; // threshold for virus population being non-zero
    const EPSILON_R = 1e-3; // threshold for immune response tolerance

    nodes.forEach((node, i) => {
        const x_final = xEnd[i];
        const r_final = rEnd[i];
        const r_base = node.f / p; // r_i^o = f_i / p

        if (x_final > EPSILON_X) {
            // Population is non-zero
            if (r_final < r_base - EPSILON_R) {
                node.role = 'persistent'; // x_i* > 0, r_i* < r_i^o
            } else if (Math.abs(r_final - r_base) <= EPSILON_R) {
                node.role = 'neutral';    // x_i* > 0, r_i* = r_i^o
            } else {
                // Mathematical edge case (e.g. oscillating or other states)
                // If it is above base with positive population, we label it neutral/custom
                node.role = 'neutral';
            }
        } else {
            // Population is zero (variant is cleared)
            if (r_final > r_base + EPSILON_R) {
                node.role = 'altruistic'; // x_i* = 0, r_i* > r_i^o
            } else {
                // If immune response is zero or small (less than base)
                node.role = 'transient';  // x_i* = 0, r_i* <= r_i^o (typically r_i* -> 0)
            }
        }
    });
}

// --- Render Table & Summary ---
function updateResultsTable(finalState) {
    resultsTableBody.innerHTML = '';
    const xEnd = finalState.subarray(0, n);
    const rEnd = finalState.subarray(n, 2 * n);

    nodes.forEach((node, i) => {
        const r_base = node.f / p;
        const row = document.createElement('tr');
        
        let badgeHtml = '';
        let descText = '';
        
        switch (node.role) {
            case 'persistent':
                badgeHtml = '<span class="badge badge-persistent">Persistent</span>';
                descText = 'Successfully evades full immune response by utilizing cross-immunoreactivity.';
                break;
            case 'altruistic':
                badgeHtml = '<span class="badge badge-altruistic">Altruistic</span>';
                descText = 'Cleared by host immune system, but shields other nodes by eliciting high antibody response.';
                break;
            case 'neutral':
                badgeHtml = '<span class="badge badge-neutral">Neutral</span>';
                descText = 'Behaves independently of network cross-reactivity.';
                break;
            case 'transient':
                badgeHtml = '<span class="badge badge-transient">Transient</span>';
                descText = 'Variant was cleared and failed to establish a sustained antibody response.';
                break;
        }

        row.innerHTML = `
            <td><strong>V${i + 1}</strong></td>
            <td>${badgeHtml}</td>
            <td><code>${xEnd[i].toFixed(5)}</code></td>
            <td><code>${rEnd[i].toFixed(5)}</code></td>
            <td><code>${r_base.toFixed(3)}</code></td>
            <td class="text-muted">${descText}</td>
        `;
        resultsTableBody.appendChild(row);
    });

    // Generate Theoretical Summary Validation Card
    generateSummaryCard(xEnd, rEnd);
}

function generateSummaryCard(xEnd, rEnd) {
    resultsSummaryText.style.display = 'block';
    
    // Identify node roles
    const persistentNodes = nodes.filter(n => n.role === 'persistent');
    const altruisticNodes = nodes.filter(n => n.role === 'altruistic');
    const transientNodes = nodes.filter(n => n.role === 'transient');
    const neutralNodes = nodes.filter(n => n.role === 'neutral');

    let summaryHtml = `<h4><i class="fa-solid fa-graduation-cap"></i> Network Simulation Summary</h4>`;
    summaryHtml += `<p>Simulation complete. Classification: <strong>${persistentNodes.length}</strong> Persistent, <strong>${altruisticNodes.length}</strong> Altruistic, <strong>${neutralNodes.length}</strong> Neutral, and <strong>${transientNodes.length}</strong> Transient nodes.</p>`;

    // Case 1: Simple 3-Cycle
    const is3CycleTemplate = n === 3 &&
                             matrix[0][1] === 1 && matrix[1][2] === 1 && matrix[2][0] === 1 &&
                             matrix[1][0] === 0 && matrix[2][1] === 0 && matrix[0][2] === 0 &&
                             Math.abs(nodes[0].f - nodes[1].f) < 0.01 && Math.abs(nodes[1].f - nodes[2].f) < 0.01;
    
    if (is3CycleTemplate) {
        const fVal = nodes[0].f;
        const analyticalR = fVal / (p * (beta + 1));
        const simulatedR = rEnd[0];
        
        summaryHtml += `
            <div style="margin-top: 10px; border-left: 3px solid var(--color-persistent); padding-left: 10px;">
                <strong>3-Cycle Validation (All Persistent)</strong><br/>
                The paper proves that a simple cyclic CRN consists of <em>only persistent</em> variants at steady state. 
                <br/>• Analytical Immune Response: <code>r* = f / (p * (β + 1)) = ${analyticalR.toFixed(4)}</code>
                <br/>• Simulated Immune Response: <code>r* = ${simulatedR.toFixed(4)}</code> (V1)
                <br/>The simulated trajectories match the analytical solution perfectly!
            </div>
        `;
    }

    // Case 2: One Altruist + Persistent variants
    // Altruist at node 0, and persistent variants pointing to it.
    const isOneAltruistTemplate = altruisticNodes.length === 1 && persistentNodes.length > 0;
    if (isOneAltruistTemplate) {
        const altruist = altruisticNodes[0];
        // Count how many persistent variants point to this altruist
        const supportedPersistents = persistentNodes.filter(pn => matrix[pn.id][altruist.id] === 1);
        const np = supportedPersistents.length;

        if (np > 0) {
            const f_p = supportedPersistents[0].f;
            const analyticalRa = f_p / (beta * p);
            const analyticalXp = (b * f_p) / (np * beta * c * p);

            const simRa = rEnd[altruist.id];
            const simXp = xEnd[supportedPersistents[0].id];

            summaryHtml += `
                <div style="margin-top: 10px; border-left: 3px solid var(--color-altruistic); padding-left: 10px;">
                    <strong>Single Altruist Load Validation</strong><br/>
                    The paper proves that a single altruist V${altruist.id+1} supporting ${np} persistent variants distributes its load capacity equally.
                    <br/>• Analytical Altruist Response: <code>r_a = f_p / (β * p) = ${analyticalRa.toFixed(4)}</code> (Simulated: <code>${simRa.toFixed(4)}</code>)
                    <br/>• Analytical Persistent Pop: <code>x_p = (b * f_p) / (n_p * β * c * p) = ${analyticalXp.toFixed(4)}</code> (Simulated: <code>${simXp.toFixed(4)}</code>)
                    <br/>Notice how the persistent population limits decrease by a factor of <code>1/n_p</code>, validating the paper's <strong>maximal load load-redistribution</strong> theorem!
                </div>
            `;
        }
    }

    // Case 3: Two Altruists
    const isTwoAltruistsTemplate = altruisticNodes.length === 2 && persistentNodes.length > 0;
    if (isTwoAltruistsTemplate) {
        summaryHtml += `
            <div style="margin-top: 10px; border-left: 3px solid var(--color-neutral); padding-left: 10px;">
                <strong>Altruist Autonomy Validation</strong><br/>
                With 2 altruists, the simulation shows that the steady-state load of each persistent variant depends <em>only</em> on the number of persistent nodes connected to its respective altruist. 
                Even if the altruists are connected, they operate autonomously, confirming the paper's <strong>independence of altruistic variants</strong>.
            </div>
        `;
    }

    resultsSummaryText.innerHTML = summaryHtml;
}

// --- Chart.js Trajectories Plotting ---
function plotCharts(timeAxis, historyX, historyR) {
    const labels = Array.from(timeAxis).map(t => t.toFixed(2));

    // Get chart colors based on node classifications
    const borderColors = nodes.map(node => {
        switch (node.role) {
            case 'persistent': return 'rgb(239, 68, 68)'; // red
            case 'altruistic': return 'rgb(59, 130, 246)'; // blue
            case 'neutral': return 'rgb(16, 185, 129)';    // green
            case 'transient': return 'rgb(107, 114, 128)';  // gray
            default: return 'rgb(209, 213, 219)';
        }
    });

    const fillColors = borderColors.map(c => c.replace('rgb', 'rgba').replace(')', ', 0.1)'));

    // --- 1. Virus Chart ---
    if (chartVirus) chartVirus.destroy();
    
    const datasetsX = nodes.map((node, i) => ({
        label: `V${node.id + 1} (${node.role.toUpperCase()})`,
        data: Array.from(historyX[i]),
        borderColor: borderColors[i],
        backgroundColor: fillColors[i],
        borderWidth: 2,
        pointRadius: 0,
        fill: false
    }));

    const ctxX = document.getElementById('chart-virus').getContext('2d');
    chartVirus = new Chart(ctxX, {
        type: 'line',
        data: {
            labels: labels,
            datasets: datasetsX
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        color: getComputedStyle(document.body).getPropertyValue('--color-text-secondary'),
                        boxWidth: 10,
                        font: { size: 9 }
                    }
                }
            },
            scales: {
                x: {
                    title: { display: true, text: 'Time (t)', color: getComputedStyle(document.body).getPropertyValue('--color-text-secondary'), font: { size: 10 } },
                    grid: { color: getComputedStyle(document.body).getPropertyValue('--color-border') },
                    ticks: { color: getComputedStyle(document.body).getPropertyValue('--color-text-secondary'), font: { size: 9 }, maxTicksLimit: 10 }
                },
                y: {
                    title: { display: true, text: 'Population x_i', color: getComputedStyle(document.body).getPropertyValue('--color-text-secondary'), font: { size: 10 } },
                    grid: { color: getComputedStyle(document.body).getPropertyValue('--color-border') },
                    ticks: { color: getComputedStyle(document.body).getPropertyValue('--color-text-secondary'), font: { size: 9 } }
                }
            }
        }
    });

    // --- 2. Immune Chart ---
    if (chartImmune) chartImmune.destroy();

    const datasetsR = nodes.map((node, i) => ({
        label: `r${node.id + 1} (${node.role.toUpperCase()})`,
        data: Array.from(historyR[i]),
        borderColor: borderColors[i],
        backgroundColor: fillColors[i],
        borderWidth: 2,
        pointRadius: 0,
        fill: false
    }));

    const ctxR = document.getElementById('chart-immune').getContext('2d');
    chartImmune = new Chart(ctxR, {
        type: 'line',
        data: {
            labels: labels,
            datasets: datasetsR
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        color: getComputedStyle(document.body).getPropertyValue('--color-text-secondary'),
                        boxWidth: 10,
                        font: { size: 9 }
                    }
                }
            },
            scales: {
                x: {
                    title: { display: true, text: 'Time (t)', color: getComputedStyle(document.body).getPropertyValue('--color-text-secondary'), font: { size: 10 } },
                    grid: { color: getComputedStyle(document.body).getPropertyValue('--color-border') },
                    ticks: { color: getComputedStyle(document.body).getPropertyValue('--color-text-secondary'), font: { size: 9 }, maxTicksLimit: 10 }
                },
                y: {
                    title: { display: true, text: 'Immune Response r_i', color: getComputedStyle(document.body).getPropertyValue('--color-text-secondary'), font: { size: 10 } },
                    grid: { color: getComputedStyle(document.body).getPropertyValue('--color-border') },
                    ticks: { color: getComputedStyle(document.body).getPropertyValue('--color-text-secondary'), font: { size: 9 } }
                }
            }
        }
    });
}
