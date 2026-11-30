const DB_NAME = 'BookingsDB';
const DB_VERSION = 1;
const STORE_NAME = 'bookings';

let db = null;

const syncChannel = new BroadcastChannel('bookings_sync');
syncChannel.onmessage = (event) => {
    if (event.data === 'updated') {
        showBookings();
    }
};

function initDB() {
    return new Promise((resolve, reject) => {
        if (db) return resolve(db);

        const openRequest = indexedDB.open(DB_NAME, DB_VERSION);

        openRequest.onupgradeneeded = (event) => {
            const database = event.target.result;
            if (!database.objectStoreNames.contains(STORE_NAME)) {
                const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
                store.createIndex('by_room', 'room', { unique: false });
            }
        };

        openRequest.onsuccess = (event) => {
            db = event.target.result;
            resolve(db);
        };

        openRequest.onerror = (event) => {
            console.error('Ошибка открытия IndexedDB:', event.target.error);
            reject(event.target.error);
        };
    });
}

async function addBooking(roomName, dateText, timeText) {
    const database = await initDB();

    return new Promise((resolve, reject) => {
        const tx = database.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);

        const booking = {
            id: Date.now(),
            room: roomName,
            date: dateText,
            time: timeText
        };

        const request = store.add(booking);

        tx.oncomplete = () => {
            syncChannel.postMessage('updated'); 
            showBookings(); 
            resolve(booking);
        };

        tx.onerror = (event) => {
            console.error('Ошибка при добавлении брони:', event.target.error);
            reject(event.target.error);
        };
    });
}

async function showBookings() {
    const container = document.querySelector('.bookings-list');
    if (!container) return;

    const database = await initDB();

    const tx = database.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll(); 

    request.onsuccess = () => {
        const list = request.result || [];
        container.innerHTML = '';

        for (let item of list) {
            container.innerHTML += `
                <div class="booking-item">
                    <div class="booking-date-box">
                        <span class="b-date">${item.date}</span>
                        <span class="b-time">${item.time}</span>
                    </div>
                    <div class="booking-details">
                        <h3>${item.room}</h3>
                        <p class="b-desc">Забронировано пользователем</p>
                    </div>
                    <div class="booking-status-col">
                        <span class="b-status confirmed">Подтверждено</span>
                        <span class="b-id">Заявка № ${String(item.id).slice(-4)}</span>
                    </div>
                    <div class="booking-actions">
                        <button type="button" class="btn-text-danger" onclick="removeBooking(${item.id})">
                            Отменить бронь
                        </button>
                    </div>
                </div>
            `;
        }
    };

    request.onerror = (event) => {
        console.error('Ошибка чтения броней:', event.target.error);
    };
}

async function removeBooking(id) {
    const database = await initDB();

    return new Promise((resolve, reject) => {
        const tx = database.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);

        store.delete(id);

        tx.oncomplete = () => {
            syncChannel.postMessage('updated'); 
            showBookings();
            resolve();
        };

        tx.onerror = (event) => {
            console.error('Ошибка при удалении брони:', event.target.error);
            reject(event.target.error);
        };
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    await initDB();
    showBookings();

    const buttons = document.querySelectorAll('button, a');
    for (let btn of buttons) {
        if (btn.textContent.toLowerCase().includes('забронировать')) {
            btn.addEventListener('click', async () => {
                const title = document.querySelector('h1')?.textContent.trim() || 'Аудитория 304';
                await addBooking(title, '16 НОЯ ПН', '10:00 — 11:30');
                alert('Бронь сохранена в IndexedDB!');
            });
        }
    }
});
1