// old starter boards, only used by the tests
function fixture(withChoice = false) {
  const {blank, create, uid, palette} = Story;
    const story = blank(withChoice ? 'The Last Ferry' : 'The Hollow Crown');
    const cast = story.characters = ['Elara', 'Rowan', 'Finn', 'Nia'].map((name, i) => ({id: uid(), name, color: palette[i]}));
    const frame = create('interaction', 0, 0, {name: 'At the Castle Gate', w: 1164, h: 516});
    const start = create('start', 32, 252);
    const gate = create('dialogue', 184, 204, {speaker: cast[1].id, text: 'Halt, traveler. Do you carry the royal seal?'});
    const test = create('condition', 462, 151, {text: 'Does the player have the royal seal?'});
    const yes = create('dialogue', 762, 82, {speaker: cast[0].id, text: 'Right here, Captain. The Queen is expecting us.'});
    const no = create('dialogue', 762, 320, {speaker: cast[2].id, text: 'We’ll have to find another way into the castle.'});
    const end1 = create('end', 1040, 130);
    const end2 = create('end', 1040, 368);
    start.links.next = gate.id;
    gate.links.next = test.id;
    if (withChoice) {
      frame.name = 'At the River Crossing';
      gate.text = 'How do you plan to pay for the crossing?';
      Object.assign(test, {type: 'choice', x: 456, y: 179, text: 'What do you say?',
        options: ['“Take this silver.”', '“I have no coin.”'], links: {option0: yes.id, option1: no.id}});
      yes.speaker = cast[3].id;
      yes.text = 'Welcome aboard! We sail at dusk.';
      no.text = 'Guess we’re swimming, then.';
    } else test.links = {true: yes.id, false: no.id};
    yes.links.next = end1.id;
    no.links.next = end2.id;
    story.nodes.push(frame, start, gate, test, yes, no, end1, end2);
    return story;
}
