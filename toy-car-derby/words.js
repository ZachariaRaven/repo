/* Total Loss: all the words of the game. Short, simple sentences. The insurer never gets excited. */
(function (root) {
const W = {
  drivers: ['', 'Reads no signs. Hits the nearest car.', 'Fast. Brakes are optional.', 'Drives backwards. Looks forwards.', 'Attacks the best car first. That can be you.'],
  risk: { easy: ['Careful', 'The other drivers had a good night.'], normal: ['Reckless', 'The other drivers know your name.'], hard: ['Uninsurable', 'The other drivers know your address.'] },
  small: ['This policy does not cover weights, presses, balls, arms, holes or fire.', 'Goose Mutual does not cover this event. Goose Mutual sold the tickets.', 'If you read this, you are not looking at the road.', 'A goose is not a lawyer. Do not ask the goose.'],
  go: ['Please drive safely.', 'You are now insured. Briefly.', 'The policy starts now. So does the problem.'],
  hit: ['{a} and {b} exchanged paint.', '{a} did not see {b}. The sun was low.', '{a} parked inside {b}.', '{a} did not wait for {b}.', '{a} met {b}. It was not a meeting.'],
  off: ['{a} no longer needs a {p}.', 'A {p} left {a}. It did not signal.', 'Lost property: one {p}. Owner: {a}.', 'The {p} of {a} is now a separate vehicle.'],
  offYou: ['Your {p} is now a separate vehicle.', 'Lost property: one {p}. Owner: you.', 'You lost your {p}. It is not under the seat.', 'Your {p} left. It did not signal.'],
  wheelYou: ['You have {n} wheels. The brochure says four.', 'Your wheel found a better job.'],
  wheel: ['{a} has {n} wheels. The brochure says four.', 'One wheel of {a} found a better job.'],
  out: { car: ['{b} closed the file on {a}.', '{a} is spare parts. Thank {b}.', '{b} retired {a}. No cake.'], 'The press': ['{a} is now a coffee table.', 'The press approved {a}. Flat rate.'], 'The steel weight': ['{a} caught the weight. With the roof.', 'Five tons visited {a}.'], 'The pit': ['{a} found the basement.', '{a} went down in value.'], 'The wrecking ball': ['The ball had the right of way. {a} did not.'], 'The steel ball': ['{a} lost at bowling.'], 'The turning arm': ['The arm waved at {a}.'], 'The flames': ['{a} is well done.'], 'A fuel barrel': ['{a} opened a fuel barrel. With the car.'], 'The ring of fire': ['{a} stood too near the fire.'], 'The motor got too hot': ['{a} cooked the motor. Rare.'], still: ['{a} parked for 10 seconds. That is a ticket.'], wheels: ['{a} tried to drive on one wheel.'], other: ['{a} is a total loss.'] },
  warn: { weight: 'Weight above you. Move.', press: 'You are in the press. Leave.', pit: 'The floor opens soon. Leave.', still: 'Move the car. {n}', fire: 'You are on fire. Drive away from it.', ring: 'Fire zone. Go to the centre.', roof: 'Wrong side up. Please wait.' },
  event: { final: 'The fire comes in now. The insurer goes out.', pit: 'The floor is open. Mind the gap.', weight: 'Delivery from above.', two: 'Two cars. One policy.' },
  win: ['The car is alive. The goose is upset.', 'You won. The car did not enjoy it.', 'Four claims. None of them yours.'],
  note(m, c) { /* the comment of the claims adjuster, from the real facts of the match */
    const won = m.winner && m.winner.i === c.i, l = [], n = c.off.length; if (won) l.push(c.hp < 10 ? 'The vehicle won with almost no vehicle left.' : c.hp > 60 ? 'The vehicle is in good condition. We suspect fraud.' : 'The vehicle still moves. We did not expect that.'); else l.push(c.place === 5 ? 'The vehicle was the first to leave. It was efficient.' : c.place === 2 ? 'The vehicle came second. There is no second.' : 'The vehicle tried. We wrote that down.');
    if (n >= 9) l.push('We looked for the car. We found the floor of the car.'); else if (n === 0) l.push('All parts are present. This is not usual.'); else l.push(`We returned ${n} loose part${n > 1 ? 's' : ''} in a bag.`);
    if (c.kos > 1) l.push(`The driver ended ${c.kos} other policies. We know where the driver lives.`); else if (c.dealt < 15) l.push('The driver hit almost nothing. We thank the driver.'); return l; },
};
W.fill = (list, o) => { const s = Array.isArray(list) ? list[Math.random() * list.length | 0] : list; return s.replace(/\{(\w)\}/g, (_, k) => o[k]).replace(/(^|\. )([a-z])/g, (q, a, b) => a + b.toUpperCase()); };
root.Derby.WORDS = W;
})(typeof window === 'undefined' ? globalThis : window);
