const P = `Write about a door you never went through.
Describe your street to someone who will arrive after you’ve gone.
What did the oldest person you know refuse to throw away?
Write an apology that never says sorry.
Tell the story of a scar. Yours or a building’s.
Give directions to a place that no longer exists.
Write about a sound you miss.
What would your hands say if they filed a complaint?
Start with the last text message you didn’t send.
Describe rain without using water words.
Write a recipe for courage.
Which rule in your childhood home was never spoken?
Write to the person who sat next to you once and never again.
Praise something ugly.
What were you doing the hour before the news came?
Write a lullaby for an adult.
Take an old saying and break it.
Describe a color to someone who has only heard music.
Write about the first time you were trusted with a key.
What does your name do when you’re not in the room?
Write from inside a photograph, looking out.
List what you’d carry if you had to walk out now.
Write about a meal that was also a goodbye.
Tell the truth about a birthday.
Who taught you to be quiet? Who taught you to be loud?
Write about a river without naming it.
Describe the inside of a closed store at night.
What did you inherit that can’t be held?
Write a prayer to something small.
Argue with a mirror.
Write about a language you almost speak.
What is the neighborhood dog thinking?
Describe someone only by what is in their car.
Write the weather report for your mood.
What did you believe at nine that you wish were true?
Write about work that nobody sees.
Give a eulogy for a habit.
Begin with “They told me not to write this.”
What waits at the bottom of the bag?
Write about hair.
Describe a kitchen at 5 a.m.
Write a letter to a town.
What would you ask an ancestor, and what would they ask back?
Write about a bridge from the river’s point of view.
Name three things you’ve lost, then find one.
Write about being early.
What is the moon tired of hearing?
Describe a dance you only do alone.
Write about a borrowed thing you never gave back.
Tell a joke that turns.
What grows where you grew up?
Write about a song that belongs to someone else now.
Describe your own voice on a recording.
Write a warning label for love.
What did the house sound like when everyone was home?
Write about a stranger’s kindness, and what it cost them.
Give a voice to an empty chair.
Write the poem your younger self needed.
What do you do with your hands when you’re lying?
Describe a wait: a line, a lobby, a season.
Write about the thing under the bed.
Start with a smell and follow it home.
What do you owe, and to whom?
Write about a teacher who got it wrong.
Describe morning as an argument.
Write about a map with a mistake in it.
What has the ocean kept?
Write about something you fixed badly.
Tell the story of your shoes.
Write to someone who will never read it.
What did you see through a window today?
Write about an inheritance of anger, or of laughter.
Describe silence between two people who love each other.
Write a list of small victories.
What would you save from the fire that isn’t yours?
Write about a phone number you still know by heart.
Make a holiday for something nobody celebrates.
Write about the walk home.
What does the city dream about?
Describe a fight using only the furniture.
Write about learning to swim, or not learning.
What is hiding in your handwriting?
Write a thank-you note to a difficult year.
Describe a crowd as one animal.
Write about a gate, a fence or a wall, and who built it.
What happens after the ending of your favorite story?
Write about bread.
Tell a secret in the third person.
What did you almost name something?
Write about light coming from the wrong place.
Describe a person by how they leave a room.
Write about a tool that outlived its owner.
What are you pretending not to know?
Write about the seat you always choose.
Give advice you’ve never followed.
Write about the first cold day.
What does forgiveness weigh?
Describe a photograph you wish existed.
Write about a promise with a date on it.
End with the sentence you’ve been avoiding.`.split('\n');

const C = `Keep every line under seven words.
Use no adjectives.
Put one number in it.
Let one line repeat.
Write it as a single sentence.
Include something you can taste.
Never use the word “I.”
End on a question.
Write exactly ten lines.
Make at least two lines rhyme.
Use one word you had to look up.
Address it to “you.”
Write it in the present tense.
Include a color, but not its name.
Start in the middle.
Use the name of a real place.
Write for ten minutes without stopping.
Make the last line the shortest.
Include something someone actually said.
Leave out the thing it’s about.
Read it aloud before you call it done.`.split('\n');

export function promptFor(date, shift = 0) {
  const d = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5) - shift;
  // Step through the list out of order so neighbors on the page aren't neighbors in the week.
  return { text: P[(d * 37) % P.length], twist: C[d % C.length] };
}
export const COUNTS = [P.length, C.length];
