const firebaseConfig = {
    apiKey: "AIzaSyBPSk2oiYTdpg2zzmtIYMTDXKsoILKkzeg",
    authDomain: "centralappliancerepair.firebaseapp.com",
    projectId: "centralappliancerepair",
    storageBucket: "centralappliancerepair.firebasestorage.app",
    messagingSenderId: "148347576448",
    appId: "1:148347576448:web:779caa6e8e5b8c181d0665",
    measurementId: "G-986J260NQZ"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

let currentUser = null;
let currentChatId = null;
let unsubscribeChats = null;
let unsubscribeMessages = null;
let unsubscribeBookings = null;
let globalBookings = [];
let currentUserRole = null;
let wakeLock = null;
let techWatchId = null;
let myAssignedBookingId = null;
let bookingsChartInstance = null;
const notificationSound = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');

// -----------------------------------------
// Global UI & Helpers
// -----------------------------------------

function showToast(message, isError = false) {
    const toast = document.getElementById('toast');
    const msgEl = document.getElementById('toast-message');
    
    const oldIcon = toast.querySelector('svg') || toast.querySelector('i');
    if (oldIcon) oldIcon.remove();
    
    const newIcon = document.createElement('i');
    newIcon.className = 'w-5 h-5 mr-3 flex-shrink-0 drop-shadow';
    
    msgEl.textContent = message;
    if(isError) {
        toast.className = 'fixed bottom-6 right-6 bg-red-900 text-white px-5 py-3.5 rounded-xl shadow-2xl z-[100] border border-red-700 flex items-center transition-all duration-300 transform';
        newIcon.setAttribute('data-lucide', 'x-circle');
        newIcon.classList.add('text-red-400');
    } else {
        toast.className = 'fixed bottom-6 right-6 bg-slate-900 text-white px-5 py-3.5 rounded-xl shadow-2xl z-[100] border border-slate-700 flex items-center transition-all duration-300 transform';
        newIcon.setAttribute('data-lucide', 'check-circle');
        newIcon.classList.add('text-emerald-400');
    }
    
    toast.insertBefore(newIcon, msgEl);
    lucide.createIcons();
    
    // show
    setTimeout(() => {
        toast.style.transform = 'translateY(0)';
        toast.style.opacity = '1';
    }, 10);
    
    setTimeout(() => {
        toast.style.transform = 'translateY(100px)';
        toast.style.opacity = '0';
    }, 3000);
}

document.getElementById('openSidebarBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.add('open');
});
document.getElementById('closeSidebarBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
});

function hideChatMobile() {
    document.getElementById('chatAreaContainer').classList.add('hidden');
    document.getElementById('chatListContainer').classList.remove('hidden');
}

window.showSection = function(sectionId) {
    document.querySelectorAll('.section').forEach(el => el.classList.add('hidden'));
    document.getElementById(`${sectionId}-section`).classList.remove('hidden');
    
    document.querySelectorAll('.sidebar-btn').forEach(btn => {
        btn.classList.remove('bg-slate-800', 'text-white');
        const icon = btn.querySelector('i');
        if(icon) icon.classList.remove('text-white');
    });
    
    const activeBtn = document.querySelector(`[data-section="${sectionId}"]`);
    if(activeBtn) {
        activeBtn.classList.add('bg-slate-800', 'text-white');
        const icon = activeBtn.querySelector('i');
        if(icon) icon.classList.add('text-white');
    }
    
    if(window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.remove('open');
    }
    
    if(sectionId === 'stats' && globalBookings.length > 0) renderChart();
}

function getStatusColor(status) {
    switch(status?.toLowerCase()) {
        case 'new': return 'bg-blue-100 text-blue-700 border-blue-200';
        case 'contacted': return 'bg-amber-100 text-amber-700 border-amber-200';
        case 'scheduled': return 'bg-purple-100 text-purple-700 border-purple-200';
        case 'enroute': return 'bg-sky-100 text-sky-700 border-sky-200';
        case 'completed': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
        default: return 'bg-slate-100 text-slate-700 border-slate-200';
    }
}

function timeAgo(date) {
    const seconds = Math.floor((new Date() - date) / 1000);
    let interval = seconds / 31536000;
    if (interval > 1) return Math.floor(interval) + "y ago";
    interval = seconds / 2592000;
    if (interval > 1) return Math.floor(interval) + "m ago";
    interval = seconds / 86400;
    if (interval > 1) return Math.floor(interval) + "d ago";
    interval = seconds / 3600;
    if (interval > 1) return Math.floor(interval) + "h ago";
    interval = seconds / 60;
    if (interval > 1) return Math.floor(interval) + "min ago";
    return Math.floor(seconds) + "s ago";
}

// -----------------------------------------
// Authentication
// -----------------------------------------

auth.onAuthStateChanged(async user => {
    if (user) {
        currentUser = user;
        const techDoc = await db.collection('technicians').doc(user.uid).get();
        if (techDoc.exists) {
            const data = techDoc.data();
            currentUserRole = data.role || 'dispatcher';
            document.getElementById('techName').textContent = data.name;
            await db.collection('technicians').doc(user.uid).update({
                status: 'online',
                lastActive: firebase.firestore.FieldValue.serverTimestamp(),
                availability: data.availability || 'free'
            });
            
            document.getElementById('loginModal').classList.add('hidden');
            
            if (currentUserRole === 'tech') {
                document.getElementById('adminDashboard').classList.add('hidden');
                document.getElementById('techDashboard').classList.remove('hidden');
                document.getElementById('techDashboard').classList.add('flex');
                startTechTelemetry();
            } else {
                document.getElementById('adminDashboard').classList.remove('hidden');
                setupRealtimeListeners();
            }
        } else {
            document.getElementById('loginModal').classList.remove('hidden');
            document.getElementById('adminDashboard').classList.add('hidden');
        }
    } else {
        document.getElementById('loginModal').classList.remove('hidden');
        document.getElementById('adminDashboard').classList.add('hidden');
        currentUser = null;
        if(unsubscribeChats) unsubscribeChats();
        if(unsubscribeBookings) unsubscribeBookings();
    }
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    const btn = document.getElementById('loginBtn');
    
    btn.innerHTML = '<div class="spinner border-t-transparent w-5 h-5"></div>';
    
    try {
        await auth.signInWithEmailAndPassword(email, password);
    } catch (err) {
        document.getElementById('loginError').classList.remove('hidden');
        document.getElementById('loginErrorText').textContent = 'Invalid credentials or permissions';
        btn.innerHTML = '<span>Authenticate</span><i data-lucide="arrow-right" class="w-4 h-4 ml-2"></i>';
        lucide.createIcons();
    }
});

window.logout = async function() {
    if(currentUser) {
        await db.collection('technicians').doc(currentUser.uid).update({ status: 'offline' });
        await auth.signOut();
    }
}

// -----------------------------------------
// Bookings & Analytics
// -----------------------------------------

function setupRealtimeListeners() {
    // 1. Live Stats (Marketing)
    db.collection('stats').doc('live').onSnapshot(doc => {
        if(doc.exists) {
            const data = doc.data();
            document.getElementById('dashB2b').textContent = data.businessesProtected || 0;
            document.getElementById('dashAvgResponse').textContent = data.avgResponse || 0;
            
            // Editor mapping
            document.getElementById('statBusinesses').value = data.businessesProtected || 0;
            document.getElementById('statAvgResponse').value = data.avgResponse || 0;
        }
    });

    // 2. Promotions
    db.collection('promotions').doc('current').onSnapshot(doc => {
        if(doc.exists) {
            const data = doc.data();
            document.getElementById('promoText').value = data.text || '';
            document.getElementById('promoDetails').value = data.details || '';
            document.getElementById('promoActive').value = data.active ? 'true' : 'false';
        }
    });

    // 3. Technicians
    db.collection('technicians').onSnapshot(snap => {
        const list = document.getElementById('techListCol');
        list.innerHTML = '';
        snap.forEach(doc => {
            const t = doc.data();
            const lastActiveStr = t.lastActive ? timeAgo(t.lastActive.toDate()) : 'Never';
            const statusDot = t.status === 'online' ? 'bg-emerald-500' : 'bg-slate-400';
            
            list.innerHTML += `
                <div class="flex flex-wrap md:flex-nowrap items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-lg shadow-sm">
                    <div class="flex items-center space-x-3 w-full md:w-1/3 mb-2 md:mb-0">
                        <div class="w-8 h-8 rounded bg-brand-200 text-brand-700 flex items-center justify-center font-bold relative">
                            ${t.name.charAt(0)}
                            <div class="absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-slate-50 ${statusDot}"></div>
                        </div>
                        <div>
                            <p class="font-bold text-sm text-slate-800">${t.name}</p>
                            <p class="text-[10px] text-slate-500 font-medium">Last active: ${lastActiveStr}</p>
                        </div>
                    </div>
                    <div class="text-xs font-mono bg-white px-2 py-1 rounded border border-slate-200 text-slate-500 w-full md:w-auto truncate mb-2 md:mb-0">${t.email}</div>
                    <button onclick="deleteTechnician('${doc.id}')" class="text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded transition">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>
                </div>
            `;
        });
        lucide.createIcons();
    });

    // 4. Chats
    unsubscribeChats = db.collection('chats')
        .orderBy('lastMessageTime', 'desc')
        .onSnapshot(snap => {
            const list = document.getElementById('chatList');
            list.innerHTML = '';
            
            let activeWaitCount = 0;
            let unreadWaitCount = 0;
            
            if(snap.empty) {
                list.innerHTML = '<div class="p-8 text-center text-slate-400">No chat history</div>';
            }
            
            snap.forEach(doc => {
                const c = doc.data();
                if(c.status !== 'closed') activeWaitCount++;
                if(c.unread && c.lastMessageSender !== 'tech' && c.status !== 'closed') {
                    unreadWaitCount++;
                    notificationSound.play().catch(e=>console.warn('Audio blocked', e));
                }
                
                const timeStr = c.lastMessageTime ? new Date(c.lastMessageTime.toDate()).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '';
                const unreadDot = (c.unread && c.lastMessageSender !== 'tech') ? `<div class="w-2.5 h-2.5 bg-brand-500 rounded-full animate-pulse shadow-sm shadow-brand-400"></div>` : '';
                const activeStyle = doc.id === currentChatId ? 'bg-white border-l-4 border-l-brand-500 shadow-sm z-10' : 'hover:bg-slate-50 border-l-4 border-l-transparent';
                
                list.innerHTML += `
                    <div onclick="selectChat('${doc.id}', '${c.customerName || 'Guest'}', '${c.status}')" 
                         class="p-4 cursor-pointer transition-all border-b border-slate-100 ${activeStyle} group relative">
                        <div class="flex justify-between items-center mb-1">
                            
                            <div class="flex items-center space-x-2">
                                <h4 class="font-bold text-sm text-slate-800">${c.customerName || 'Guest'}</h4>
                                ${c.hasBooking ? '<span class="bg-indigo-600 text-white text-[9px] px-1.5 py-0.5 rounded shadow-sm font-bold uppercase tracking-wider flex items-center"><i data-lucide="shield-check" class="w-2.5 h-2.5 mr-0.5"></i> Verified</span>' : ''}
                            </div>
                            <span class="text-xs text-slate-400">${timeStr}</span>
                        </div>
                        <div class="flex justify-between items-center">
                            <p class="text-xs text-slate-500 truncate pr-4 ${c.status === 'closed' ? 'italic' : ''}">${c.status === 'closed' ? 'Archived' : 'Active conversation...'}</p>
                            ${unreadDot}
                        </div>
                    </div>
                `;
            });
            
            document.getElementById('activeChatsBadge').innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500 inline-block mr-2 animate-pulse"></span> ${activeWaitCount} Active`;
            document.getElementById('dashActiveChats').textContent = activeWaitCount;
            
            const deskBadge = document.getElementById('unreadChatsBadge');
            const mobBadge = document.getElementById('mobileUnreadBadge');
            if(unreadWaitCount > 0) {
                deskBadge.textContent = unreadWaitCount;
                deskBadge.classList.remove('hidden');
                mobBadge.classList.remove('hidden');
            } else {
                deskBadge.classList.add('hidden');
                mobBadge.classList.add('hidden');
            }
        });

    // 5. Bookings
    unsubscribeBookings = db.collection('bookings')
        .orderBy('createdAt', 'desc')
        .onSnapshot(snap => {
            globalBookings = [];
            let todayCount = 0;
            const startOfToday = new Date();
            startOfToday.setHours(0,0,0,0);
            
            snap.forEach(doc => {
                const b = doc.data();
                b.id = doc.id;
                globalBookings.push(b);
                if(b.createdAt && b.createdAt.toDate() >= startOfToday) todayCount++;
            });
            
            document.getElementById('dashTodayBookings').textContent = todayCount;
            renderBookings();
            renderRecentLeads();
            renderChart();
        });
}

function renderBookings() {
    const list = document.getElementById('bookingsTableBody');
    const filter = document.getElementById('bookingFilter').value;
    const term = document.getElementById('searchInput').value.toLowerCase();
    
    list.innerHTML = '';
    
    const filtered = globalBookings.filter(b => {
        const matchesFilter = filter === 'all' || (b.status || 'new').toLowerCase() === filter;
        const searchStr = `${b.firstName || ''} ${b.lastName || ''} ${b.phone || ''} ${b.email || ''}`.toLowerCase();
        const matchesSearch = searchStr.includes(term);
        return matchesFilter && matchesSearch;
    });
    
    if(filtered.length === 0) {
        list.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-slate-500">No bookings match your criteria</td></tr>';
        return;
    }
    
    filtered.forEach(b => {
        const status = (b.status || 'new').toLowerCase();
        const sc = getStatusColor(status);
        const dateStr = b.createdAt ? new Date(b.createdAt.toDate()).toLocaleDateString() : 'N/A';
        
        list.innerHTML += `
            <tr class="hover:bg-slate-50/50 transition-colors group">
                <td class="px-6 py-4">
                    <div class="font-bold text-slate-800">${b.firstName || ''} ${b.lastName || ''}</div>
                    <div class="text-xs text-slate-500">ID: ${b.id.substring(0,6)}...</div>
                </td>
                <td class="px-6 py-4">
                    <div class="text-slate-800">${b.phone || 'No phone'}</div>
                    <div class="text-xs text-slate-500 truncate w-32">${b.email || ''}</div>
                </td>
                <td class="px-6 py-4">
                    <div class="font-medium text-slate-700">${b.appliance || 'General'}</div>
                    <div class="text-xs font-bold ${b.urgency==='emergency'?'text-red-500':'text-slate-500'}">${b.urgency?.toUpperCase() || 'STANDARD'}</div>
                </td>
                <td class="px-6 py-4 text-slate-500 font-medium">${dateStr}</td>
                <td class="px-6 py-4">
                    <span class="px-2.5 py-1 text-xs font-bold rounded-full border uppercase tracking-wider ${sc}">
                        ${status}
                    </span>
                </td>
                <td class="px-6 py-4 text-right">
                    <button onclick="viewBookingDetails('${b.id}')" class="p-1.5 text-brand-600 hover:bg-brand-50 rounded transition border border-transparent hover:border-brand-200 mr-1 shadow-sm" title="View Full Details">
                        <i data-lucide="eye" class="w-4 h-4"></i>
                    </button>
                    <button onclick="deleteBooking('${b.id}')" class="p-1.5 text-red-500 hover:bg-red-50 rounded transition border border-transparent hover:border-red-200 shadow-sm" title="Delete Booking">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>
                </td>
            </tr>
        `;
    });
    lucide.createIcons();
}

function renderRecentLeads() {
    const list = document.getElementById('dashRecentBookings');
    list.innerHTML = '';
    const slice = globalBookings.slice(0, 5);
    
    if(slice.length === 0) {
        list.innerHTML = '<div class="p-4 text-center text-slate-400 text-sm">No leads generated yet</div>';
        return;
    }
    
    slice.forEach(b => {
        const timeStr = b.createdAt ? timeAgo(b.createdAt.toDate()) : 'Recently';
        list.innerHTML += `
            <div class="p-4 hover:bg-slate-50 transition-colors flex justify-between items-center cursor-pointer" onclick="viewBookingDetails('${b.id}')">
                <div>
                    <h4 class="font-bold text-slate-800 text-sm">${b.firstName || 'Guest'} ${b.lastName || ''}</h4>
                    <p class="text-xs text-slate-500">${b.appliance || 'Appliance'} Repair</p>
                </div>
                <div class="text-right flex flex-col items-end">
                    <span class="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 rounded mb-1">${(b.status||'New').toUpperCase()}</span>
                    <span class="text-[10px] text-slate-400">${timeStr}</span>
                </div>
            </div>
        `;
    });
}

window.renderChart = function() {
    if(globalBookings.length === 0) return;
    document.getElementById('chartSkeleton').classList.add('hidden');
    
    const ctx = document.getElementById('bookingsChart').getContext('2d');
    
    // Group last 7 days
    const counts = {};
    for(let i=6; i>=0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        counts[d.toLocaleDateString(undefined, {weekday:'short'})] = 0;
    }
    
    globalBookings.forEach(b => {
        if(b.createdAt) {
            const dStr = b.createdAt.toDate().toLocaleDateString(undefined, {weekday:'short'});
            if(counts[dStr] !== undefined) counts[dStr]++;
        }
    });
    
    if(bookingsChartInstance) bookingsChartInstance.destroy();
    
    bookingsChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: Object.keys(counts),
            datasets: [{
                label: 'Bookings',
                data: Object.values(counts),
                borderColor: '#0f172a',
                backgroundColor: 'rgba(15, 23, 42, 0.05)',
                borderWidth: 3,
                tension: 0.4,
                fill: true,
                pointBackgroundColor: '#fff',
                pointBorderColor: '#0f172a',
                pointBorderWidth: 2,
                pointRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 }, grid: { borderDash: [5, 5] } },
                x: { grid: { display: false } }
            }
        }
    });
}

document.getElementById('bookingFilter').addEventListener('change', renderBookings);
document.getElementById('searchInput').addEventListener('input', renderBookings);


// -----------------------------------------
// Modal Operations
// -----------------------------------------

window.viewBookingDetails = function(id) {
    const b = globalBookings.find(x => x.id === id);
    if(!b) return;
    
    const d = b.createdAt ? new Date(b.createdAt.toDate()).toLocaleString() : 'N/A';
    const sc = getStatusColor(b.status || 'new');
    
    // Convert status to select
    const statusSelectHTML = `
        <select id="modalStatusSelect" onchange="updateBookingStatus('${b.id}', this.value)" class="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-brand-500 font-bold outline-none cursor-pointer">
            <option value="new" ${b.status==='new'?'selected':''}>NEW</option>
            <option value="contacted" ${b.status==='contacted'?'selected':''}>CONTACTED</option>
            <option value="scheduled" ${b.status==='scheduled'?'selected':''}>SCHEDULED</option>
            <option value="enroute" ${b.status==='enroute'?'selected':''}>EN ROUTE (ETA)</option>
            <option value="completed" ${b.status==='completed'?'selected':''}>COMPLETED</option>
        </select>
    `;
    
    document.getElementById('bookingModalContent').innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-y-6 gap-x-8">
            <div class="col-span-1 md:col-span-2 bg-slate-50 p-4 rounded-xl border border-slate-100 flex justify-between items-center">
                <div>
                    <span class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Current Status</span>
                    ${statusSelectHTML}
                </div>
                <div class="text-right">
                    <span class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Time Submitted</span>
                    <span class="text-sm font-medium text-slate-700">${d}</span>
                </div>
            </div>
            
            <div>
                <span class="block text-xs font-bold text-brand-500 uppercase tracking-wider mb-1"><i data-lucide="user" class="inline w-3 h-3 mr-1"></i>Client Name</span>
                <p class="text-base font-semibold text-slate-800">${b.firstName || ''} ${b.lastName || ''}</p>
            </div>
            <div>
                <span class="block text-xs font-bold text-brand-500 uppercase tracking-wider mb-1"><i data-lucide="phone" class="inline w-3 h-3 mr-1"></i>Primary Phone</span>
                <p class="text-base font-semibold text-slate-800">${b.phone || 'N/A'}</p>
            </div>
            <div class="col-span-1 md:col-span-2">
                <span class="block text-xs font-bold text-brand-500 uppercase tracking-wider mb-1"><i data-lucide="mail" class="inline w-3 h-3 mr-1"></i>Email Address</span>
                <p class="text-base font-semibold text-slate-800">${b.email || 'N/A'}</p>
            </div>
            <div class="col-span-1 md:col-span-2">
                <span class="block text-xs font-bold text-brand-500 uppercase tracking-wider mb-1"><i data-lucide="map-pin" class="inline w-3 h-3 mr-1"></i>Service Address</span>
                <p class="text-base font-semibold text-slate-800">${b.address || 'N/A'}</p>
            </div>
            
            <div class="col-span-1 md:col-span-2 border-t border-slate-100 pt-6 mt-2">
                <span class="block text-xs font-bold text-brand-500 uppercase tracking-wider mb-1"><i data-lucide="wrench" class="inline w-3 h-3 mr-1"></i>Service Request</span>
                <p class="text-base font-semibold text-slate-800 bg-slate-50 p-3 rounded border border-slate-100">${b.appliance || 'Not Specified'}</p>
            </div>
            
            <div>
                <span class="block text-xs font-bold text-red-500 uppercase tracking-wider mb-1"><i data-lucide="alert-triangle" class="inline w-3 h-3 mr-1"></i>Urgency Level</span>
                <p class="text-base font-bold text-slate-800">${(b.urgency || 'Standard').toUpperCase()}</p>
            </div>
            ${(b.lat && b.lng) ? `
            <div class="col-span-1 md:col-span-2 border-t border-slate-100 pt-6 mt-2">
                <div class="flex justify-between items-center mb-2">
                    <span class="block text-xs font-bold text-brand-500 uppercase tracking-wider"><i data-lucide="map" class="inline w-3 h-3 mr-1"></i>Live Coordinates</span>
                    <a href="https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}" target="_blank" class="text-xs bg-brand-600 text-white px-3 py-1.5 rounded shadow-sm hover:bg-brand-700 transition font-bold">Get Directions</a>
                </div>
                <div class="rounded-lg overflow-hidden border border-slate-200 shadow-inner h-48 w-full relative z-0">
                    <iframe width="100%" height="100%" frameborder="0" style="border:0" src="https://maps.google.com/maps?q=${b.lat},${b.lng}&t=&z=15&ie=UTF8&iwloc=&output=embed" allowfullscreen></iframe>
                </div>
            </div>` : ''}
        </div>
    `;
    
    document.getElementById('bookingModalFooter').innerHTML = `
        <button onclick="startChatFromBooking('${b.id}', '${b.firstName || ''}')" class="flex items-center text-sm font-bold text-brand-600 hover:text-brand-800 transition py-2 px-4 rounded-lg hover:bg-brand-50 border border-transparent hover:border-brand-200">
            <i data-lucide="message-square" class="w-4 h-4 mr-2"></i> Chat
        </button>
        ${(b.status==='contacted' && b.lat) ? `<button onclick="autoDispatch('${b.id}')" class="flex items-center text-sm font-bold text-indigo-600 hover:text-indigo-800 transition py-2 px-4 rounded-lg bg-indigo-50 border border-indigo-200 shadow-sm hover:bg-indigo-100 ml-2 shadow-indigo-200"><i data-lucide="radar" class="w-4 h-4 mr-1"></i> Auto-Dispatch</button>` : ''}
        <div class="flex space-x-3">
            <button onclick="deleteBooking('${b.id}')" class="flex items-center text-sm font-bold text-red-600 hover:text-red-800 transition py-2 px-4 rounded-lg bg-red-50 border border-red-200 shadow-sm hover:bg-red-100">
                <i data-lucide="trash-2" class="w-4 h-4 mr-2"></i> Delete
            </button>
            <button onclick="closeBookingModal()" class="flex items-center text-sm font-bold text-white bg-slate-900 transition py-2 px-6 rounded-lg shadow-md hover:bg-slate-800">
                Done
            </button>
        </div>
    `;
    
    document.getElementById('bookingModal').classList.remove('hidden');
    // small flex adjustment
    setTimeout(() => {
        document.getElementById('bookingModal').children[0].classList.add('scale-100');
    }, 10);
    lucide.createIcons();
}

window.closeBookingModal = function() {
    document.getElementById('bookingModal').classList.add('hidden');
}

window.updateBookingStatus = async function(id, status) {
    try {
        await db.collection('bookings').doc(id).update({ status: status });
        showToast('Booking status updated!');
        
        if (status === 'enroute') {
            const eta = prompt("Technician En Route! Enter ETA in minutes (e.g. '15') to notify client:");
            if (eta) {
                const q = await db.collection('chats').where('bookingId', '==', id).get();
                if (!q.empty) {
                    const chatId = q.docs[0].id;
                    const msg = `UPDATE: Your technician is now on the way to your location! Estimated Arrival Time: ${eta} minutes.`;
                    await db.collection('chats').doc(chatId).collection('messages').add({
                        message: msg, sender: 'agent', timestamp: firebase.firestore.FieldValue.serverTimestamp()
                    });
                    await db.collection('chats').doc(chatId).update({
                        lastMessage: msg, lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(), lastMessageSender: 'agent', status: 'active', unread: true
                    });
                    showToast('Client automatically notified of ETA!');
                }
            }
        }
    } catch(e) { showToast('Error updating status', true); }
}

window.deleteBooking = async function(id) {
    if(!confirm("Are you sure you want to permanently delete this booking?")) return;
    try {
        await db.collection('bookings').doc(id).delete();
        closeBookingModal();
        showToast('Booking deleted');
    } catch(e) { showToast('Error deleting', true); }
}

window.deleteTechnician = async function(id) {
    if(!confirm("Are you sure you want to delete this technician? This unlinks their UI permissions.")) return;
    try {
        await db.collection('technicians').doc(id).delete();
        showToast('Technician rights removed');
    } catch(e) { showToast('Error deleting', true); }
}

// -----------------------------------------
// Chat Operations
// -----------------------------------------

window.selectChat = async function(chatId, customerName, status) {
    currentChatId = chatId;
    document.getElementById('selectedChatName').textContent = customerName;
    document.getElementById('selectedChatStatus').textContent = status === 'closed' ? 'Archived Session' : 'Active Connection';
    
    document.getElementById('messageInput').disabled = (status === 'closed');
    document.getElementById('messageSubmitBtn').disabled = (status === 'closed');
    
    document.getElementById('closeChatUIBtn').classList.remove('hidden');
    document.getElementById('deleteChatUIBtn').classList.remove('hidden');
    
    if(window.innerWidth <= 768) {
        document.getElementById('chatListContainer').classList.add('hidden');
        document.getElementById('chatAreaContainer').classList.remove('hidden');
        document.getElementById('chatAreaContainer').classList.add('flex');
    }
    
    if(status !== 'closed') {
        await db.collection('chats').doc(chatId).update({ unread: false });
    }
    
    if(unsubscribeMessages) unsubscribeMessages();
    
    unsubscribeMessages = db.collection('chats').doc(chatId).collection('messages')
        .orderBy('timestamp', 'asc')
        .onSnapshot(snap => {
            const container = document.getElementById('chatMessages');
            container.innerHTML = '';
            
            let lastDate = null;
            
            snap.forEach(doc => {
                const msg = doc.data();
                const d = msg.timestamp ? msg.timestamp.toDate() : new Date();
                const dateStr = d.toLocaleDateString();
                const timeStr = d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
                
                if(dateStr !== lastDate) {
                    container.innerHTML += `<div class="w-full flex justify-center my-4"><span class="px-3 py-1 bg-slate-100 rounded-full text-[10px] font-bold text-slate-400 uppercase tracking-widest">${dateStr}</span></div>`;
                    lastDate = dateStr;
                }
                
                const isTech = msg.sender === 'tech';
                
                if (isTech) {
                    container.innerHTML += `
                        <div class="flex justify-end mb-4 animate-fade-in pr-2">
                            <div class="max-w-[75%] bg-brand-900 border border-brand-800 rounded-2xl p-3 shadow-sm rounded-tr-sm">
                                <p class="text-sm text-white">${msg.message || msg.text || ''}</p>
                                <span class="text-[10px] text-brand-300 mt-1 block tracking-wide">${timeStr}</span>
                            </div>
                        </div>
                    `;
                } else {
                    container.innerHTML += `
                        <div class="flex justify-start mb-4 animate-fade-in pl-2">
                            <div class="w-8 h-8 rounded-full bg-slate-200 flex-shrink-0 mr-2 flex items-center justify-center font-bold text-slate-500 shadow-inner">
                                ${customerName.charAt(0).toUpperCase()}
                            </div>
                            <div class="max-w-[75%] bg-white border border-slate-200 rounded-2xl p-3 shadow-sm rounded-tl-sm">
                                <p class="text-sm text-slate-800">${msg.message || msg.text || ''}</p>
                                <span class="text-[10px] text-slate-400 mt-1 block tracking-wide">${timeStr}</span>
                            </div>
                        </div>
                    `;
                }
            });
            setTimeout(() => { container.scrollTop = container.scrollHeight; }, 100);
        });
}

document.getElementById('messageForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if(!currentChatId) return;
    
    const input = document.getElementById('messageInput');
    const text = input.value.trim();
    if(!text) return;
    
    input.value = '';
    input.focus();
    
    try {
        await db.collection('chats').doc(currentChatId).collection('messages').add({
            message: text,
            sender: 'tech',
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        await db.collection('chats').doc(currentChatId).update({
            lastMessage: text,
            lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
            lastMessageSender: 'tech',
            status: 'active'
        });
    } catch(e) { showToast('Error sending message', true); }
});

window.startChatFromBooking = async function(bookingId, clientName) {
    try {
        const chatsRef = db.collection('chats');
        const q = await chatsRef.where('bookingId', '==', bookingId).get();
        
        let chatId;
        if (q.empty) {
            const newChat = await chatsRef.add({
                customerName: clientName || 'Guest',
                status: 'waiting',
                bookingId: bookingId,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
                unread: true
            });
            chatId = newChat.id;
        } else {
            chatId = q.docs[0].id;
        }
        closeBookingModal();
        showSection('chats');
        selectChat(chatId, clientName || 'Guest', 'waiting');
    } catch(e) { showToast('Failed to start chat', true); }
}

window.endCurrentChat = async function() {
    if(!currentChatId) return;
    if(confirm('Are you sure you want to securely close this chat?')) {
        try {
            await db.collection('chats').doc(currentChatId).update({ status: 'closed' });
            clearChatUI();
            showToast('Chat session closed');
        } catch(e) { console.error(e); }
    }
}

window.deleteCurrentChat = async function() {
    if(!currentChatId) return;
    if(confirm('WARNING: Are you sure you want to permanently delete this chat record from the database?')) {
        try {
            await db.collection('chats').doc(currentChatId).delete();
            clearChatUI();
            showToast('Chat permanently wiped');
        } catch(e) { console.error(e); }
    }
}

function clearChatUI() {
    document.getElementById('selectedChatName').textContent = 'Select a conversation';
    document.getElementById('selectedChatStatus').textContent = 'Inbox ready';
    document.getElementById('chatMessages').innerHTML = '<div class="h-full flex items-center justify-center flex-col text-slate-400"><div class="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4 text-slate-300"><i data-lucide="message-square" class="w-8 h-8"></i></div><p>Session Ended</p></div>';
    document.getElementById('messageInput').disabled = true;
    document.getElementById('messageSubmitBtn').disabled = true;
    document.getElementById('closeChatUIBtn').classList.add('hidden');
    document.getElementById('deleteChatUIBtn').classList.add('hidden');
    lucide.createIcons();
    currentChatId = null;
    if(unsubscribeMessages) unsubscribeMessages();
}

// -----------------------------------------
// Forms Submissions (Promos, Techs, Stats)
// -----------------------------------------

document.getElementById('promoForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        await db.collection('promotions').doc('current').set({
            text: document.getElementById('promoText').value,
            details: document.getElementById('promoDetails').value,
            active: document.getElementById('promoActive').value === 'true'
        });
        showToast('Promotion banner pushed live!');
    } catch(err) { showToast('Failed to push banner', true); }
});

document.getElementById('statsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        await db.collection('stats').doc('live').update({
            businessesProtected: parseInt(document.getElementById('statBusinesses').value) || 0,
            avgResponse: parseInt(document.getElementById('statAvgResponse').value) || 0
        });
        showToast('Marketing metrics updated!');
    } catch(err) { showToast('Failed to update stats', true); }
});

document.getElementById('techForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.textContent = 'Generating...';
    
    try {
        const email = document.getElementById('techEmailIn').value;
        const password = document.getElementById('techPasswordIn').value;
        const name = document.getElementById('techNameIn').value;
        const role = document.getElementById('techRoleIn').value;

        const secondaryApp = firebase.initializeApp(firebaseConfig, "SecondaryApp_" + Date.now());
        const userCredential = await secondaryApp.auth().createUserWithEmailAndPassword(email, password);
        const newUid = userCredential.user.uid;
        
        await secondaryApp.auth().signOut();
        await secondaryApp.delete();

        await db.collection('technicians').doc(newUid).set({
            name: name,
            email: email,
            role: role,
            availability: 'free',
            currentLocation: null,
            status: 'offline',
            lastActive: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        e.target.reset();
        showToast('Account Authenticated & Added to Directory');
    } catch(err) { 
        console.error(err);
        showToast(err.message || 'Error creating entity', true); 
    }
    btn.textContent = 'Create Admin Account';
});

// Init
lucide.createIcons();


// ==========================================
// MASSIVE DISPATCH & FLEET ROUTING LOGIC
// ==========================================

async function startTechTelemetry() {
    try {
        if ('wakeLock' in navigator) {
            wakeLock = await navigator.wakeLock.request('screen');
            wakeLock.addEventListener('release', () => console.log('Wake Lock released'));
        } else {
            console.warn('wakeLock not supported');
        }
    } catch (err) { console.error('Wake Lock error:', err); }

    if (navigator.geolocation && currentUser) {
        techWatchId = navigator.geolocation.watchPosition(async (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            await db.collection('technicians').doc(currentUser.uid).update({
                currentLocation: { lat, lng },
                lastActive: firebase.firestore.FieldValue.serverTimestamp()
            });
        }, (err) => console.error(err), { enableHighAccuracy: true, maximumAge: 5000 });
    }

    db.collection('bookings').where('assignedTech', '==', currentUser.uid).onSnapshot(snap => {
        let foundJob = false;
        snap.forEach(doc => {
            const b = doc.data();
            b.id = doc.id;
            if (b.status === 'assigned' || b.status === 'enroute') {
                foundJob = true;
                myAssignedBookingId = b.id;
                
                document.getElementById('techIdleScope').classList.add('hidden');
                document.getElementById('techJobScope').classList.remove('hidden');
                
                document.getElementById('jobClientName').textContent = `${b.firstName} ${b.lastName}`;
                document.getElementById('jobClientAddress').textContent = b.address;
                document.getElementById('jobProblem').textContent = b.appliance;
                document.getElementById('jobUrgency').textContent = b.urgency;
                
                if(b.status === 'enroute') {
                    document.getElementById('techAcceptBtn').classList.add('hidden');
                    document.getElementById('techCompleteBtn').classList.remove('hidden');
                } else {
                    document.getElementById('techAcceptBtn').classList.remove('hidden');
                    document.getElementById('techCompleteBtn').classList.add('hidden');
                    notificationSound.play();
                }
            }
        });
        
        if(!foundJob) {
            myAssignedBookingId = null;
            document.getElementById('techIdleScope').classList.remove('hidden');
            document.getElementById('techJobScope').classList.add('hidden');
            if (currentUser) {
                db.collection('technicians').doc(currentUser.uid).update({ availability: 'free' });
            }
        }
        lucide.createIcons();
    });
}

window.acceptJob = async function() {
    if(!myAssignedBookingId) return;
    const techDoc = await db.collection('technicians').doc(currentUser.uid).get();
    const techLat = techDoc.data()?.currentLocation?.lat;
    const techLng = techDoc.data()?.currentLocation?.lng;
    
    const bDoc = await db.collection('bookings').doc(myAssignedBookingId).get();
    const bLat = bDoc.data()?.lat;
    const bLng = bDoc.data()?.lng;
    
    await db.collection('bookings').doc(myAssignedBookingId).update({ status: 'enroute' });
    
    if(techLat && bLat) {
        try {
            const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${techLng},${techLat};${bLng},${bLat}?overview=false`);
            const data = await res.json();
            if(data.routes && data.routes.length > 0) {
                const durationSeconds = data.routes[0].duration;
                const minutes = Math.ceil(durationSeconds / 60);
                
                const q = await db.collection('chats').where('bookingId', '==', myAssignedBookingId).get();
                if(!q.empty) {
                    const chatId = q.docs[0].id;
                    const msg = `AUTOMATED UPDATE: The nearest technician has accepted your request and is mapping your route. ETA: ${minutes} minutes depending on traffic.`;
                    await db.collection('chats').doc(chatId).collection('messages').add({
                        message: msg, sender: 'agent', timestamp: firebase.firestore.FieldValue.serverTimestamp()
                    });
                    await db.collection('chats').doc(chatId).update({
                        lastMessage: msg, lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(), lastMessageSender: 'agent', status: 'active', unread: true
                    });
                }
            }
        } catch(e) { console.error("OSRM Error", e); }
    }
    
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${bLat},${bLng}`, '_blank');
}

window.completeJob = async function() {
    if(!myAssignedBookingId) return;
    await db.collection('bookings').doc(myAssignedBookingId).update({ status: 'completed' });
}

function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const f1 = lat1 * Math.PI/180;
    const f2 = lat2 * Math.PI/180;
    const df = (lat2-lat1) * Math.PI/180;
    const dl = (lon2-lon1) * Math.PI/180;
    const a = Math.sin(df/2) * Math.sin(df/2) + Math.cos(f1) * Math.cos(f2) * Math.sin(dl/2) * Math.sin(dl/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

window.autoDispatch = async function(bookingId) {
    const bDoc = await db.collection('bookings').doc(bookingId).get();
    const b = bDoc.data();
    if(!b.lat || !b.lng) return showToast('Cannot auto-dispatch: No GPS coordinates on this booking!', true);
    
    const snap = await db.collection('technicians').where('role', '==', 'tech').where('status', '==', 'online').where('availability', '==', 'free').get();
    if(snap.empty) return showToast('No currently free & online technicians available.', true);
    
    let closestTechId = null;
    let minDistance = Infinity;
    
    snap.forEach(doc => {
        const t = doc.data();
        if(t.currentLocation && t.currentLocation.lat) {
            const dist = haversineDistance(b.lat, b.lng, t.currentLocation.lat, t.currentLocation.lng);
            if(dist < minDistance) {
                minDistance = dist;
                closestTechId = doc.id;
            }
        }
    });
    
    if(!closestTechId) return showToast('Technicians are online but none have valid GPS locks yet.', true);
    
    try {
        await db.collection('bookings').doc(bookingId).update({
            assignedTech: closestTechId,
            status: 'assigned',
            assignedAt: Date.now()
        });
        await db.collection('technicians').doc(closestTechId).update({ availability: 'busy' });
        showToast('Successfully dispatched to closest technician!');
        closeBookingModal();
    } catch(e) { showToast('Dispatch failed', true); }
}

setInterval(() => {
    if(currentUserRole !== 'dispatcher') return;
    db.collection('bookings').where('status', '==', 'assigned').get().then(snap => {
        snap.forEach(doc => {
            const b = doc.data();
            if(b.assignedAt && (Date.now() - b.assignedAt > 300000)) {
                db.collection('bookings').doc(doc.id).update({
                    assignedTech: null,
                    status: 'contacted',
                    assignedAt: null
                });
            }
        });
    });
}, 60000);

// ========== CMS ADMIN LOGIC ==========
db.collection('content').doc('global').onSnapshot(doc => {
    if(doc.exists && document.getElementById('cmsForm')) {
        const data = doc.data();
        if(data.heroText) document.getElementById('cmsHeroIn').value = data.heroText;
        if(data.price1) document.getElementById('cmsPrice1In').value = data.price1;
        if(data.price2) document.getElementById('cmsPrice2In').value = data.price2;
        if(data.price3) document.getElementById('cmsPrice3In').value = data.price3;
        
        if(data.strike1) document.getElementById('cmsStrike1In').value = data.strike1;
        if(data.strike2) document.getElementById('cmsStrike2In').value = data.strike2;
        if(data.strike3) document.getElementById('cmsStrike3In').value = data.strike3;

        if(data.phone) document.getElementById('cmsPhoneIn').value = data.phone;
        if(data.email) document.getElementById('cmsEmailIn').value = data.email;
        if(data.hours1) document.getElementById('cmsHours1In').value = data.hours1;
        if(data.hours2) document.getElementById('cmsHours2In').value = data.hours2;
        if(data.theme) document.getElementById('cmsThemeIn').value = data.theme;
    }
});

document.getElementById('cmsForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        await db.collection('content').doc('global').set({
            heroText: document.getElementById('cmsHeroIn').value,
            price1: document.getElementById('cmsPrice1In').value || '$65',
            price2: document.getElementById('cmsPrice2In').value || '$150-350',
            price3: document.getElementById('cmsPrice3In').value || '$400-800',
            strike1: document.getElementById('cmsStrike1In').value || null,
            strike2: document.getElementById('cmsStrike2In').value || null,
            strike3: document.getElementById('cmsStrike3In').value || null,
            phone: document.getElementById('cmsPhoneIn').value,
            email: document.getElementById('cmsEmailIn').value,
            hours1: document.getElementById('cmsHours1In').value,
            hours2: document.getElementById('cmsHours2In').value,
            theme: document.getElementById('cmsThemeIn').value
        }, { merge: true });
        showToast('Enterprise Content Payload securely broadcast live!');
    } catch(err) {
        showToast('Failed to push updates', true);
        console.error(err);
    }
});