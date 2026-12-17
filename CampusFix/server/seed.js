const bcrypt = require('bcrypt');
const { openDatabase, requestStore } = require('./database');
const { validateRequest } = require('./rules');

// Age in minutes, title, location, category, priority, description, and any staff notes in order.
const samples = [
  [12, 'AC not cooling in lecture hall', 'Building A', '204', 'Air Conditioning', 'High',
    'The air conditioner runs but the air stays warm, even at the lowest temperature.'],
  [45, 'Leaking faucet in restroom', 'Building B', '105', 'Plumbing', 'Medium',
    'The tap on the left keeps dripping after the handle is closed.', 'The plumber is checking the valve.'],
  [120, 'Projector won’t turn on', 'Building C', '302', 'IT & Equipment', 'High',
    'The projector does not respond to the remote or the power button on the unit.'],
  [180, 'Flickering lights in study area', 'Library', '201', 'Electrical', 'Medium',
    'Three lights over the reading tables are flickering.', 'Checking the light fittings.', 'Replaced three lamps and tested the circuit.'],
  [240, 'Broken chair in computer lab', 'Building D', '112', 'Furniture', 'Low',
    'The back of the chair at workstation 8 is loose. The chair has been set aside.'],
  [360, 'Spill near the cafeteria', 'Student Center', 'G01', 'Cleaning', 'Medium',
    'There is a sticky patch on the floor near the main cafeteria entrance.', 'A cleaner is on the way with a wet floor sign.'],
  [600, 'Loose power outlet', 'Building B', '311', 'Electrical', 'High',
    'The outlet beside the whiteboard is coming away from the wall.', 'Power to this outlet is off while we inspect it.'],
  [1440, 'Slow drain in locker room', 'Sports Center', 'G03', 'Plumbing', 'Medium',
    'Water pools around the drain near the entrance to the showers.', 'Inspecting the drain.', 'Cleared the blockage and checked water flow.'],
  [1570, 'Whiteboard needs cleaning', 'Building A', '103', 'Cleaning', 'Low',
    'There are old ink stains across the board that will not come off with a dry eraser.'],
  [2100, 'No sound from speakers', 'Building C', '101', 'IT & Equipment', 'Medium',
    'The room speakers are silent with multiple laptops connected.', 'Testing the amplifier and cables.'],
  [2900, 'Door handle is stuck', 'Library', '203', 'Other', 'Medium',
    'The study room door is hard to open from the hallway.', 'Checking the latch.', 'Adjusted the strike plate and lubricated the latch.'],
  [3100, 'Noisy air conditioner', 'Building D', '205', 'Air Conditioning', 'Low',
    'The unit above the windows makes a rattling noise every time it starts.'],
  [4320, 'Unstable desk near window', 'Building C', '201', 'Furniture', 'Low',
    'The table nearest the window rocks whenever someone writes on it.', 'Looking for a replacement foot.', 'Fitted a new foot and levelled the desk.'],
  [5900, 'Printer paper jam', 'Library', 'G01', 'IT & Equipment', 'Medium',
    'The printer screen shows a paper jam even after the tray was emptied.', 'Checking the paper feed.'],
  [7200, 'Water fountain is leaking', 'Sports Center', '101', 'Plumbing', 'High',
    'Water is running onto the floor from under the fountain.', 'Shut off the supply.', 'Replaced the hose and dried the surrounding area.'],
  [8640, 'Window latch is broken', 'Building A', '315', 'Other', 'Low',
    'The last window on the right will not close securely.'],
  [10080, 'Light out in hallway', 'Student Center', '102', 'Electrical', 'Medium',
    'The light just outside the room is out, making the hallway dark.', 'Checking the bulb.', 'Replaced the bulb and confirmed it is working.'],
  [11520, 'Lab tables need cleaning', 'Building B', '210', 'Cleaning', 'Low',
    'Dust has collected on the tables after the repair work last week.', 'Assigned to the morning crew.', 'Cleaned all lab tables and mopped the floor.']
];

function seed(db) {
  const store = requestStore(db);
  const add = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
  return db.transaction(() => {
    if (db.prepare('SELECT 1 FROM users LIMIT 1').get()) return false;
    const student = add.run('Nour Hassan', 'student@example.com', bcrypt.hashSync('Student123!', 10), 'student').lastInsertRowid;
    const staff = add.run('Karim Ali', 'staff@example.com', bcrypt.hashSync('Staff123!', 10), 'staff').lastInsertRowid;
    const now = Date.now();
    samples.forEach(([age, title, building, room, category, priority, description, progress, resolution], i) => {
      const { data, errors } = validateRequest({ title, building, room, category, priority, description });
      if (Object.keys(errors).length) throw new Error(`Invalid seed: ${title}`);
      const time = fraction => new Date(now - age * fraction * 60000).toISOString();
      const { id } = store.create(data, i % 4 === 1 ? staff : student, time(1));
      if (progress) store.advance(id, 'In Progress', progress, staff, time(0.7));
      if (resolution) store.advance(id, 'Resolved', resolution, staff, time(0.2));
    });
    return true;
  })();
}

if (require.main === module) {
  const db = openDatabase();
  console.log(seed(db) ? 'Added two demo accounts and 18 requests.' : 'Existing database left unchanged.');
  db.close();
}

module.exports = { seed };
