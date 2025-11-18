document.addEventListener('DOMContentLoaded', () => {
    const diagramContainer = document.getElementById('diagram-container');
    const movementForm = document.getElementById('movement-form');
    const csvFileInput = document.getElementById('csv-file-input');
    const csvMovementsInput = document.getElementById('csv-movements-input');
    const fromGroupSelect = document.getElementById('from-group');
    const toGroupSelect = document.getElementById('to-group');
    const moveHistoryContainer = document.getElementById('move-history');
    const timelineSlider = document.getElementById('timeline-slider');
    const timelineLabel = document.getElementById('timeline-label');
    const filterButton = document.getElementById('filter-button');
    const toggleArrowsCheckbox = document.getElementById('toggle-arrows');
    const filterModal = document.getElementById('filter-modal');
    const loginsModal = document.getElementById('logins-modal');
    const moveLoginsModal = document.getElementById('move-logins-modal');
    const closeButtons = document.querySelectorAll('.close-button');
    const filterChecklist = document.getElementById('filter-checklist');
    const applyFilterButton = document.getElementById('apply-filter-button');
    const loginsGroupName = document.getElementById('logins-group-name');
    const loginsList = document.getElementById('logins-list');
    const moveLoginsChecklist = document.getElementById('move-logins-checklist');
    const confirmMoveLoginsButton = document.getElementById('confirm-move-logins-button');

    let initialGroups = [];
    let groups = [];
    let allMovements = [];
    let activeMovements = [];
    let isLoginBased = false;

    function initializeDefaultData() {
        isLoginBased = false;
        groups = [
            { id: 'mx-phone', name: 'MX Phone', hc: { morning: 20, evening: 20 }, logins: [] },
            { id: 'mx-chat', name: 'MX Chat', hc: { morning: 15, evening: 15 }, logins: [] },
            { id: 'us-phone', name: 'US Phone', hc: { morning: 17, evening: 17 }, logins: [] },
            { id: 'us-chat', name: 'US Chat', hc: { morning: 12, evening: 13 }, logins: [] }
        ];
        initialGroups = JSON.parse(JSON.stringify(groups));
        allMovements = [];
        activeMovements = [];
        updateStateForTimeline(0);
    }

    function updateStateForTimeline(sliderValue) {
        groups = JSON.parse(JSON.stringify(initialGroups));
        
        for (let i = 0; i < sliderValue; i++) {
            const move = activeMovements[i];
            const fromGroup = groups.find(g => g.id === move.from);
            const toGroup = groups.find(g => g.id === move.to);
            if (fromGroup && toGroup) {
                if (isLoginBased) {
                    const movedLogins = move.loginsToMove;
                    fromGroup.logins = fromGroup.logins.filter(l => !movedLogins.find(ml => ml.id === l.id));
                    toGroup.logins.push(...movedLogins);
                } else {
                    fromGroup.hc.morning -= move.count.morning;
                    fromGroup.hc.evening -= move.count.evening;
                    toGroup.hc.morning += move.count.morning;
                    toGroup.hc.evening += move.count.evening;
                }
            }
        }
        render(sliderValue);
    }

    timelineSlider.addEventListener('input', (e) => {
        const sliderValue = parseInt(e.target.value, 10);
        updateStateForTimeline(sliderValue);
    });

    toggleArrowsCheckbox.addEventListener('change', () => {
        updateStateForTimeline(timelineSlider.value);
    });

    csvFileInput.addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            const text = e.target.result;
            const newGroups = [];
            const rows = text.split('\n').filter(row => row.trim() !== '');
            const headers = rows[0].split(',').map(h => h.trim());
            isLoginBased = headers.includes('Login') && headers.includes('Shift');

            rows.slice(1).forEach((row, index) => {
                const values = row.split(',');
                const groupData = {};
                headers.forEach((header, i) => groupData[header] = values[i].trim());

                let group = newGroups.find(g => g.name === groupData.GroupName);
                if (!group) {
                    group = { id: `group-${index}-${groupData.GroupName.replace(/\s+/g, '-').toLowerCase()}`, name: groupData.GroupName, hc: { morning: 0, evening: 0 }, logins: [] };
                    newGroups.push(group);
                }

                if (isLoginBased) {
                    group.logins.push({ id: groupData.Login, shift: groupData.Shift.toLowerCase() });
                } else {
                    group.hc.morning = parseInt(groupData.MorningHC, 10);
                    group.hc.evening = parseInt(groupData.EveningHC, 10);
                }
            });

            if (newGroups.length > 0) {
                groups = newGroups;
                initialGroups = JSON.parse(JSON.stringify(groups));
                allMovements = [];
                activeMovements = [];
                updateStateForTimeline(0);
            }
        };
        reader.readAsText(file);
    });

    csvMovementsInput.addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            const text = e.target.result;
            const rows = text.split('\n').filter(row => row.trim() !== '');
            rows.slice(1).forEach((row, index) => {
                const [name, date, from, to, morningCount, eveningCount] = row.split(',');
                const fromGroup = initialGroups.find(g => g.name === from.trim());
                const toGroup = initialGroups.find(g => g.name === to.trim());
                if (name && date && fromGroup && toGroup && morningCount && eveningCount && !isNaN(parseInt(morningCount, 10)) && !isNaN(parseInt(eveningCount, 10))) {
                    allMovements.push({
                        name: name.trim(), date: date.trim(), from: fromGroup.id, to: toGroup.id,
                        count: { morning: parseInt(morningCount.trim(), 10), evening: parseInt(eveningCount.trim(), 10) }
                    });
                } else {
                    alert(`Invalid data in movement CSV on row ${index + 1}: ${row}.`);
                }
            });
            allMovements.sort((a, b) => new Date(a.date) - new Date(b.date));
            activeMovements = [...allMovements];
            updateStateForTimeline(activeMovements.length);
        };
        reader.readAsText(file);
    });

    function drawMovementLines(movementsToDraw) {
        const existingSvg = diagramContainer.querySelector('svg');
        if (existingSvg) existingSvg.remove();
        if (!toggleArrowsCheckbox.checked) return;

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        Object.assign(svg.style, { position: 'absolute', top: '0', left: '0', width: '100%', height: '100%', pointerEvents: 'none' });
        diagramContainer.appendChild(svg);

        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        const morningMarker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
        morningMarker.setAttribute('id', 'arrow-morning');
        morningMarker.setAttribute('viewBox', '0 0 10 10');
        morningMarker.setAttribute('refX', '5');
        morningMarker.setAttribute('refY', '5');
        morningMarker.setAttribute('markerWidth', '6');
        morningMarker.setAttribute('markerHeight', '6');
        morningMarker.setAttribute('orient', 'auto-start-reverse');
        const morningPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        morningPath.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
        morningPath.setAttribute('fill', 'blue');
        morningMarker.appendChild(morningPath);
        defs.appendChild(morningMarker);

        const eveningMarker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
        eveningMarker.setAttribute('id', 'arrow-evening');
        eveningMarker.setAttribute('viewBox', '0 0 10 10');
        eveningMarker.setAttribute('refX', '5');
        eveningMarker.setAttribute('refY', '5');
        eveningMarker.setAttribute('markerWidth', '6');
        eveningMarker.setAttribute('markerHeight', '6');
        eveningMarker.setAttribute('orient', 'auto-start-reverse');
        const eveningPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        eveningPath.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
        eveningPath.setAttribute('fill', 'orange');
        eveningMarker.appendChild(eveningPath);
        defs.appendChild(eveningMarker);
        svg.appendChild(defs);

        movementsToDraw.forEach(move => {
            const fromBox = document.getElementById(move.from);
            const toBox = document.getElementById(move.to);
            if (fromBox && toBox) {
                const rect1 = fromBox.getBoundingClientRect();
                const rect2 = toBox.getBoundingClientRect();
                const containerRect = diagramContainer.getBoundingClientRect();
                const startX = rect1.left + rect1.width / 2 - containerRect.left;
                const startY = rect1.top + rect1.height / 2 - containerRect.top;
                const endX = rect2.left + rect2.width / 2 - containerRect.left;
                const endY = rect2.top + rect2.height / 2 - containerRect.top;
                if (move.count.morning > 0) {
                    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                    line.setAttribute('x1', startX - 5);
                    line.setAttribute('y1', startY);
                    line.setAttribute('x2', endX - 5);
                    line.setAttribute('y2', endY);
                    line.setAttribute('stroke', 'blue');
                    line.setAttribute('stroke-width', '2');
                    line.setAttribute('marker-end', 'url(#arrow-morning)');
                    svg.appendChild(line);
                }
                if (move.count.evening > 0) {
                    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                    line.setAttribute('x1', startX + 5);
                    line.setAttribute('y1', startY);
                    line.setAttribute('x2', endX + 5);
                    line.setAttribute('y2', endY);
                    line.setAttribute('stroke', 'orange');
                    line.setAttribute('stroke-width', '2');
                    line.setAttribute('marker-end', 'url(#arrow-evening)');
                    svg.appendChild(line);
                }
            }
        });
    }

    function render(activeMovesCount = activeMovements.length) {
        diagramContainer.innerHTML = '';
        if (activeMovesCount === activeMovements.length) {
            fromGroupSelect.innerHTML = '';
            toGroupSelect.innerHTML = '';
        }
        moveHistoryContainer.innerHTML = '';
        groups.forEach(group => {
            const morningHc = isLoginBased ? group.logins.filter(l => l.shift === 'morning').length : group.hc.morning;
            const eveningHc = isLoginBased ? group.logins.filter(l => l.shift === 'evening').length : group.hc.evening;
            const totalHc = morningHc + eveningHc;
            const box = document.createElement('div');
            box.className = 'group-box';
            box.id = group.id;
            box.innerHTML = `<h3>${group.name}</h3>
                           <p>Total: ${totalHc}</p>
                           <p><small>M: ${morningHc} | E: ${eveningHc}</small></p>
                           ${isLoginBased ? `<button class="view-logins-btn" data-group-id="${group.id}">View Logins</button>` : ''}`;
            diagramContainer.appendChild(box);
            if (activeMovesCount === activeMovements.length) {
                const option1 = document.createElement('option');
                option1.value = group.id;
                option1.textContent = group.name;
                fromGroupSelect.appendChild(option1);
                const option2 = document.createElement('option');
                option2.value = group.id;
                option2.textContent = group.name;
                toGroupSelect.appendChild(option2);
            }
        });

        if (isLoginBased) {
            document.querySelectorAll('.view-logins-btn').forEach(button => {
                button.addEventListener('click', (e) => {
                    const groupId = e.target.dataset.groupId;
                    const group = groups.find(g => g.id === groupId);
                    loginsGroupName.textContent = `Logins for ${group.name}`;
                    loginsList.innerHTML = '';
                    group.logins.forEach(login => {
                        const item = document.createElement('div');
                        item.textContent = `${login.id} (${login.shift})`;
                        loginsList.appendChild(item);
                    });
                    loginsModal.style.display = 'block';
                });
            });
        }

        timelineSlider.max = activeMovements.length;
        timelineSlider.value = activeMovesCount;
        if (activeMovesCount === 0) {
            timelineLabel.textContent = 'Initial State';
        } else {
            const currentMove = activeMovements[activeMovesCount - 1];
            timelineLabel.textContent = currentMove.date ? `${currentMove.name} (${currentMove.date})` : currentMove.name;
        }
        const movementsToDisplay = activeMovements.slice(0, activeMovesCount);
        movementsToDisplay.forEach(move => {
            const fromGroupName = initialGroups.find(g => g.id === move.from)?.name || 'N/A';
            const toGroupName = initialGroups.find(g => g.id === move.to)?.name || 'N/A';
            const moveItem = document.createElement('div');
            moveItem.className = 'move-item';
            moveItem.textContent = `${move.name}: M:${move.count.morning}, E:${move.count.evening} from ${fromGroupName} to ${toGroupName}`;
            moveHistoryContainer.appendChild(moveItem);
        });
        setTimeout(() => drawMovementLines(movementsToDisplay), 0);
    }

    movementForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const moveName = document.getElementById('move-name').value;
        const moveDate = document.getElementById('move-date').value;
        const fromGroupId = fromGroupSelect.value;
        const toGroupId = toGroupSelect.value;

        if (isLoginBased) {
            const fromGroup = groups.find(g => g.id === fromGroupId);
            moveLoginsChecklist.innerHTML = '';
            fromGroup.logins.forEach(login => {
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.id = `move-${login.id}`;
                checkbox.value = login.id;
                const label = document.createElement('label');
                label.htmlFor = `move-${login.id}`;
                label.textContent = `${login.id} (${login.shift})`;
                const br = document.createElement('br');
                moveLoginsChecklist.appendChild(checkbox);
                moveLoginsChecklist.appendChild(label);
                moveLoginsChecklist.appendChild(br);
            });
            moveLoginsModal.style.display = 'block';
        } else {
            const morningCount = parseInt(document.getElementById('morning-count').value, 10) || 0;
            const eveningCount = parseInt(document.getElementById('evening-count').value, 10) || 0;
            if (fromGroupId === toGroupId) {
                alert('Cannot move headcount within the same group.');
                return;
            }
            if (morningCount === 0 && eveningCount === 0) {
                alert('Please enter a headcount for at least one shift.');
                return;
            }
            const fromGroup = groups.find(g => g.id === fromGroupId);
            if (fromGroup.hc.morning < morningCount) {
                alert(`Not enough headcount in ${fromGroup.name} for the morning shift to move.`);
                return;
            }
            if (fromGroup.hc.evening < eveningCount) {
                alert(`Not enough headcount in ${fromGroup.name} for the evening shift to move.`);
                return;
            }
            allMovements.push({
                name: moveName, date: moveDate, from: fromGroupId, to: toGroupId,
                count: { morning: morningCount, evening: eveningCount }
            });
            allMovements.sort((a, b) => new Date(a.date) - new Date(b.date));
            activeMovements = [...allMovements];
            updateStateForTimeline(activeMovements.length);
            movementForm.reset();
        }
    });

    confirmMoveLoginsButton.onclick = () => {
        const moveName = document.getElementById('move-name').value;
        const moveDate = document.getElementById('move-date').value;
        const fromGroupId = fromGroupSelect.value;
        const toGroupId = toGroupSelect.value;
        const selectedLoginIds = Array.from(moveLoginsChecklist.querySelectorAll('input:checked')).map(cb => cb.value);
        const fromGroup = groups.find(g => g.id === fromGroupId);
        const loginsToMove = fromGroup.logins.filter(l => selectedLoginIds.includes(l.id));

        allMovements.push({
            name: moveName, date: moveDate, from: fromGroupId, to: toGroupId,
            loginsToMove: loginsToMove,
            count: {
                morning: loginsToMove.filter(l => l.shift === 'morning').length,
                evening: loginsToMove.filter(l => l.shift === 'evening').length
            }
        });
        allMovements.sort((a, b) => new Date(a.date) - new Date(b.date));
        activeMovements = [...allMovements];
        updateStateForTimeline(activeMovements.length);
        movementForm.reset();
        moveLoginsModal.style.display = 'none';
    };

    filterButton.onclick = () => {
        filterChecklist.innerHTML = '';
        allMovements.forEach((move, index) => {
            const isChecked = activeMovements.includes(move);
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.id = `move-${index}`;
            checkbox.value = index;
            checkbox.checked = isChecked;
            const label = document.createElement('label');
            label.htmlFor = `move-${index}`;
            label.textContent = `${move.name} (${move.date})`;
            const br = document.createElement('br');
            filterChecklist.appendChild(checkbox);
            filterChecklist.appendChild(label);
            filterChecklist.appendChild(br);
        });
        filterModal.style.display = 'block';
    };

    closeButtons.forEach(button => {
        button.onclick = () => {
            filterModal.style.display = 'none';
            loginsModal.style.display = 'none';
            moveLoginsModal.style.display = 'none';
        };
    });

    applyFilterButton.onclick = () => {
        const selectedIndices = Array.from(filterChecklist.querySelectorAll('input:checked')).map(cb => parseInt(cb.value, 10));
        activeMovements = selectedIndices.map(index => allMovements[index]);
        activeMovements.sort((a, b) => new Date(a.date) - new Date(b.date));
        updateStateForTimeline(activeMovements.length);
        filterModal.style.display = 'none';
    };

    window.onclick = (event) => {
        if (event.target == filterModal || event.target == loginsModal || event.target == moveLoginsModal) {
            filterModal.style.display = 'none';
            loginsModal.style.display = 'none';
            moveLoginsModal.style.display = 'none';
        }
    };

    initializeDefaultData();
});
