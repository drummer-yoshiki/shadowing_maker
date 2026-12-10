/**
 * samples.js
 * APIキー設定前でもすぐ試せる300語前後の英語シャドウイング用サンプル会話
 */

(function (global) {
  'use strict';

  global.SAMPLE_DIALOGUES = [
    {
      id: 'sample-remote-work',
      title: 'Balancing Remote Work and Coffee Shop Focus',
      level: 'B1-B2',
      topic: 'Daily Life & Work',
      situation: 'カフェで偶然会った同僚2人が、リモートワークの集中術や朝のルーティンについて話す会話',
      speakers: [
        { name: 'Emma', role: 'Product Designer' },
        { name: 'Liam', role: 'Frontend Developer' },
      ],
      turns: [
        {
          speaker: 'Emma',
          text: "Hey Liam, I didn't expect to run into you here on a Tuesday morning. Are you working from this cafe today?",
          ja: 'ねえリアム、火曜の朝にここで会うとは思わなかったよ。今日はこのカフェで仕事してるの？',
        },
        {
          speaker: 'Liam',
          text: "Emma! What a nice surprise. Yeah, my apartment gets a little too quiet after a few hours, so I like coming here for a change of scenery. How about you?",
          ja: 'エマ！嬉しい偶然だね。うん、部屋だと数時間で静かすぎちゃって、気分転換によくここに来るんだ。君は？',
        },
        {
          speaker: 'Emma',
          text: "Same here. Whenever I have to brainstorm new layouts, sitting at my home desk makes me feel stuck. The background hum here actually helps me focus much better.",
          ja: '私も同じ。新しいレイアウトを考えるとき、家のデスクだと行き詰まるんだよね。ここの程よい雑音がむしろ集中させてくれるの。',
        },
        {
          speaker: 'Liam',
          text: "I totally get that. There is something about the smell of espresso and soft jazz that puts my brain into work mode. Have you tried their seasonal oat latte yet?",
          ja: 'すごくわかるよ。エスプレッソの香りと静かなジャズで仕事モードに入るよね。季節限定のオーツラテ、もう試した？',
        },
        {
          speaker: 'Emma',
          text: "Not yet, I usually just order a plain iced Americano. Is it too sweet, or does it still have a strong coffee flavor?",
          ja: 'まだだよ、いつも普通のアイスアメリカーノだから。甘すぎる感じ？それともコーヒーの味はしっかりしてる？',
        },
        {
          speaker: 'Liam',
          text: "It's surprisingly balanced. They add just a hint of cinnamon, so it's comforting without tasting like dessert. By the way, how is the redesign for the mobile onboarding flow going?",
          ja: '驚くほどバランスがいいよ。シナモンが少しだけ入ってて、デザートっぽくならずにほっとする味なんだ。ところで、モバイルのオンボーディング画面のリデザインはどう？',
        },
        {
          speaker: 'Emma',
          text: "Pretty well! We cut two unnecessary steps from the signup process, and early testers finished almost twice as fast. I'll share the prototype in our afternoon standup.",
          ja: 'かなり順調！サインアップの不要な手順を2つ削ったら、初期テスターの完了速度がほぼ2倍になったよ。午後のスタンドアップでプロトタイプを共有するね。',
        },
        {
          speaker: 'Liam',
          text: "That sounds awesome. Cutting friction at the very beginning makes such a huge difference. Let me know if you need a quick engineering review before the meeting.",
          ja: 'それは素晴らしいね。最初のつまずきを減らすのって本当に大きな違いが出るから。会議前にエンジニア視点のチェックが必要なら言ってよ。',
        },
        {
          speaker: 'Emma',
          text: "Thanks, Liam! I might actually take you up on that around eleven. First, I'm going to grab that cinnamon oat latte before the lunch rush starts.",
          ja: 'ありがとうリアム！11時ごろにお願いするかも。まずはランチの混雑が始まる前に、そのシナモンオーツラテを買ってくるね。',
        },
        {
          speaker: 'Liam',
          text: "Good call, the line gets pretty long right after noon. I'll save the seat by the window with the power outlet so we can look over your Figma screens together.",
          ja: 'いい判断だね、正午を過ぎると列がかなり長くなるから。窓際のコンセント付きの席を取っておくから、後で一緒にFigmaの画面を見よう。',
        },
      ],
    },
    {
      id: 'sample-weekend-trip',
      title: 'Planning a Spontaneous Weekend Train Trip',
      level: 'B1',
      topic: 'Travel',
      situation: '友人2人が、週末に電車で海沿いの小さな町へ小旅行する計画を立てる会話',
      speakers: [
        { name: 'Emma', role: 'Friend' },
        { name: 'Liam', role: 'Friend' },
      ],
      turns: [
        {
          speaker: 'Emma',
          text: "Do you have any big plans for this weekend? I've been staring at screens all week and I really need to get out of the city.",
          ja: '今週末って何か大きな予定ある？今週ずっと画面を見てたから、本当に街から出たくなってて。',
        },
        {
          speaker: 'Liam',
          text: "Honestly, my schedule is completely open. Were you thinking about going hiking, or heading somewhere near the coast?",
          ja: '正直、予定は完全に空いてるよ。ハイキングを考えてたの？それとも海沿いのどこか？',
        },
        {
          speaker: 'Emma',
          text: "I was looking at that small seaside town about ninety minutes away by express train. People say the harbor market on Saturday mornings has incredible fresh seafood.",
          ja: '特急電車で90分くらいの小さな海辺の町を見てたんだ。土曜の朝に開かれる港の市場は、新鮮なシーフードが最高らしいよ。',
        },
        {
          speaker: 'Liam',
          text: "Oh, I've heard great things about that place! Isn't there also a scenic coastal trail that connects the harbor to an old lighthouse?",
          ja: 'おお、そこのいい評判を聞いたことある！港から古い灯台までつながる景色のいい海沿いの遊歩道もあったよね？',
        },
        {
          speaker: 'Emma',
          text: "Yes, exactly! It's an easy forty-minute walk with ocean views the whole way. If we catch the eight-fifteen train, we'll arrive just in time for breakfast by the water.",
          ja: 'そう、まさにそこ！ずっと海を見ながら歩ける気軽な40分のコースなんだ。8時15分の電車に乗れば、海辺での朝食にぴったり着くよ。',
        },
        {
          speaker: 'Liam',
          text: "Count me in. Should we stay overnight at a local guesthouse, or keep it simple as a day trip?",
          ja: '僕も行くよ。地元のゲストハウスに1泊する？それとも気軽に日帰りにする？',
        },
        {
          speaker: 'Emma',
          text: "A day trip sounds easier since it's so last-minute, and we can still catch the sunset before taking the evening train back. That way we get Sunday to relax at home too.",
          ja: '直前だから日帰りの方が気楽かな。夕焼けを見てから夜の電車で帰れるし、日曜は家でゆっくりできるしね。',
        },
        {
          speaker: 'Liam',
          text: "Perfect. I'll check the weather forecast and reserve two window seats on the ocean side. Don't forget to bring a light jacket because the breeze gets chilly after sunset.",
          ja: '完璧だね。天気予報を確認して、海側の窓際席を2つ予約しておくよ。日が落ちると海風が冷えるから、薄いジャケットを忘れずにね。',
        },
      ],
    },
  ];
})(window);
