# Central Appliance Repair - Master Fleet CRM

This directory contains the proprietary back-office Cloud Software used to manage Central Appliance Repair operations. What began as a standard dashboard has been engineered into a **Full-Scale Fleet Management and Automated Dispatch System**.

## 🚀 Key Features

### 1. Dual-Role Architecture
The application runs on a powerful role-based authentication check, automatically diverging the UI based on the user's role:
- **Platform Dispatchers:** Receive the full analytical dashboard, booking tables, active chats, personnel controls, and marketing toggles.
- **Field Technicians:** Receive a heavily simplified, mobile-first "Radar Mode" interface optimized for viewing inside a service van.

### 2. Real-Time Telemetry & Tracking
- **WakeLock API Integration:** The Technician dashboard actively requests permission to prevent the mobile device's screen from turning off, allowing uninterrupted background processing.
- **High-Accuracy GPS:** The application runs a continuous `navigator.geolocation.watchPosition` loop to broadcast the technician's exact vehicle coordinates directly into the Firebase system for dispatcher visibility.

### 3. Automated Haversine Dispatching
- **Closest-Tech Algorithm:** Dispatchers can click an "Auto-Dispatch Tech" button on a new client booking. The system mathematically tracks the Haversine distance between the Client's drop pin and every *Online/Free* Technician's live GPS ping, instantly assigning the job to the closest physical employee.
- **Chronological Timeouts:** A global 5-minute timeout loop runs silently in the background on the dispatcher screen. If a technician ignores a ping or falls asleep, the cronjob strips the assignment, marks the technician as 'unavailable', and prepares the booking for re-assignment.

### 4. Dynamic Live ETAs (OSRM Integration)
- **Automated Client Notification:** When a Field Technician accepts an assignment and clicks "Route via GPS", the system natively opens Google Maps for them to drive.
- **Background Physics Engine:** Simultaneously, the backend queries the **Open Source Routing Machine (OSRM)** API. It generates the exact real-world driving duration (accounting for roads) between the Technician and the Client, rounds it to the nearest minute, and **automatically injects that exact ETA as a text message into the Client's Live Chat!**

### 5. Administrative CRM Controls
- **Live Chat Management:** Dispatchers can juggle multiple active real-time customer chats, accompanied by audio notifications and unread-status badges.
- **Full Booking CRUD:** Dispatchers can search, filter, update statuses, and hard-delete any booking request instantly.
- **Proxy Authentication Engine:** The "Personnel Access" tab uses a sophisticated Secondary-App Initialization bypass to securely register new Field Technicians into the Firebase Auth panel without accidentally logging out the current active Dispatcher.
- **Marketing Controls:** Dispatchers can remotely manipulate the "Stat Counters" and "Promotional Banners" shown on the client-facing website in real-time.
- **Analytics:** Integrated Chart.js to render a 7-day trailing velocity graph of incoming bookings.

## 🛠 Technology Stack
- **Framework:** Vanilla JS & HTML5
- **Styling:** Tailwind CSS
- **Database:** Google Firebase (Authentication & Firestore)
- **APIs:** 
  - Haversine Mathematics (Geodetic Calculation)
  - Google Maps Native Routing (`dir/?api=1`)
  - OSRM (Driving Duration Logistics)
  - Screen Wake-Lock API
