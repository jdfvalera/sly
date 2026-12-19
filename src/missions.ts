// Original mission deck. "{target}" is replaced with a random other player when dealt.
// Points: 1 = easy, 2 = medium, 3 = hard.

export interface MissionTemplate {
  id: string;
  text: string;
  points: 1 | 2 | 3;
}

const easy = [
  'Get someone to give you a high five.',
  'Get someone to say "seriously?"',
  'Get someone to tell you what time it is.',
  'Get someone to pass you something you could easily reach yourself.',
  'Get someone to say the name of a fruit.',
  'Get someone to laugh at a joke you tell.',
  'Get someone to agree with an obviously wrong fact.',
  'Get someone to show you a photo on their phone.',
  'Get someone to fist bump you.',
  'Get someone to say "no way."',
  'Get someone to tell you their favorite movie.',
  'Get someone to name a color you are wearing.',
  'Get {target} to say your name.',
  'Get {target} to answer a question with a question.',
  'Get {target} to give you a thumbs up.',
  'Get someone to say the word "literally."',
  'Get someone to clink glasses with you.',
  'Get someone to compliment your shoes.',
  'Get someone to stand up.',
  'Get someone to tell you what they had for breakfast.',
  'Get someone to spell a word out loud.',
  'Get someone to count to five out loud.',
  'Get {target} to say "fair enough."',
  'Get someone to make an animal noise.',
];

const medium = [
  'Get someone to sing at least one line of a song.',
  'Get someone to do their best impression of a celebrity.',
  'Get someone to switch seats with you.',
  'Get someone to say "pineapple."',
  'Get someone to take a selfie with you.',
  'Get someone to tell you an embarrassing story.',
  'Get someone to hum a TV theme song.',
  'Get someone to arm wrestle you.',
  'Get someone to say "I love you" (any context counts).',
  'Get someone to name three dinosaurs.',
  'Get {target} to hold your drink for you.',
  'Get {target} to teach you a word in another language.',
  'Get {target} to draw something for you.',
  'Get someone to pretend to be a waiter for you.',
  'Get someone to do a little dance.',
  'Get someone to whisper something to you.',
  'Get someone to say the alphabet backwards for at least four letters.',
  'Get someone to stand on one foot.',
  'Get someone to touch their nose.',
  'Get someone to give you a fake name.',
  'Get {target} to say "banana" twice in one sentence.',
  'Get someone to tell you their star sign and then argue about it.',
  'Get someone to swap one item of clothing or jewelry with you.',
  'Get someone to describe their dream house.',
  'Get someone to rate something out of ten.',
  'Get {target} to try on your jacket, hat or glasses.',
];

const hard = [
  'Get someone to do a cartwheel, handstand or push-up.',
  'Get someone to speak in an accent for a full sentence.',
  'Get someone to pretend to propose to you.',
  'Get someone to call you "captain."',
  'Get someone to sing "Happy Birthday" to you.',
  'Get someone to say "I have made a terrible mistake."',
  'Get someone to bark like a dog.',
  'Get {target} to give you a piggyback ride.',
  'Get {target} to say the word "spatula."',
  'Get {target} to text you a heart emoji.',
  'Get someone to start a slow clap.',
  'Get someone to narrate what you are doing like a nature documentary.',
  'Get someone to say "the eagle has landed."',
  'Get someone to read something out loud in a robot voice.',
  'Get someone to bow to you.',
  'Get two people to play rock paper scissors in front of you.',
  'Get someone to say "moist."',
  'Get {target} to do the worm, the robot or the moonwalk.',
];

let n = 0;
const make = (texts: string[], points: 1 | 2 | 3): MissionTemplate[] =>
  texts.map((text) => ({ id: `m${++n}`, text, points }));

export const MISSIONS: MissionTemplate[] = [...make(easy, 1), ...make(medium, 2), ...make(hard, 3)];
