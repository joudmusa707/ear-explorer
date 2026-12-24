// Ear Explorer – one entry per selectable part.
// To add a part or change a text, edit this file only.
//   id      : unique name used in the code
//   nodes   : names of the pieces inside public/gltf/inner-ear.glb that belong to this part
//   key     : keyboard shortcut for testing in the emulator
//   audio   : recorded narration files (Stage 5). Until they exist, the browser's voice reads the text.
// NOTE: texts must be checked by a medical person before release.

export const PARTS = [
  {
    id: 'cochlea',
    nodes: ['cochlea'],
    key: '1',
    en: {
      name: 'Cochlea',
      group: 'Hearing',
      text:
        'A fluid-filled tube coiled like a snail shell, about the size of a pea. ' +
        'Thousands of tiny hair cells inside turn sound vibrations into electrical signals. ' +
        'High notes are picked up near its entrance, low notes near its tip.',
    },
    ar: {
      name: 'القوقعة',
      group: 'السمع',
      text:
        'أنبوب مملوء بالسائل وملتف مثل صدفة الحلزون، بحجم حبة البازلاء تقريبًا. ' +
        'في داخله آلاف الخلايا الشعرية الصغيرة التي تحوّل اهتزازات الصوت إلى إشارات كهربائية. ' +
        'الأصوات الحادة تُلتقط قرب مدخلها، والأصوات الغليظة قرب قمتها.',
    },
    audio: { en: 'audio/en/cochlea.mp3', ar: 'audio/ar/cochlea.mp3' },
  },
  {
    id: 'canals',
    nodes: ['lateral_canal', 'posterior_superior_canals'],
    key: '2',
    en: {
      name: 'Semicircular canals',
      group: 'Balance',
      text:
        'Three fluid-filled loops set at right angles, like the corner of a box. ' +
        'When you turn, nod or tilt your head, the fluid lags behind and bends tiny hair cells. ' +
        'This tells your brain how your head is rotating.',
    },
    ar: {
      name: 'القنوات الهلالية',
      group: 'التوازن',
      text:
        'ثلاث حلقات مملوءة بالسائل، متعامدة على بعضها مثل زاوية الصندوق. ' +
        'عندما تدير رأسك أو تومئ به أو تميله، يتأخر السائل في الحركة فيثني خلايا شعرية صغيرة. ' +
        'وهكذا يعرف دماغك كيف يدور رأسك.',
    },
    audio: { en: 'audio/en/canals.mp3', ar: 'audio/ar/canals.mp3' },
  },
  {
    id: 'cochlear_nerve',
    nodes: ['cochlear_nerve'],
    key: '3',
    en: {
      name: 'Cochlear nerve',
      group: 'Hearing',
      text:
        'Tens of thousands of nerve fibres that carry sound signals from the cochlea to the brainstem. ' +
        'It is one half of the eighth cranial nerve, the nerve of hearing and balance.',
    },
    ar: {
      name: 'العصب القوقعي',
      group: 'السمع',
      text:
        'عشرات الآلاف من الألياف العصبية التي تنقل إشارات الصوت من القوقعة إلى جذع الدماغ. ' +
        'وهو نصف العصب القحفي الثامن، عصب السمع والتوازن.',
    },
    audio: { en: 'audio/en/cochlear_nerve.mp3', ar: 'audio/ar/cochlear_nerve.mp3' },
  },
  {
    id: 'vestibular_nerve',
    nodes: ['vestibular_nerve'],
    key: '4',
    en: {
      name: 'Vestibular nerve',
      group: 'Balance',
      text:
        'Carries balance signals from the semicircular canals and the balance sacs to the brain. ' +
        'Together with the cochlear nerve it forms the eighth cranial nerve. ' +
        'Inflammation of this nerve can cause sudden, severe dizziness.',
    },
    ar: {
      name: 'العصب الدهليزي',
      group: 'التوازن',
      text:
        'ينقل إشارات التوازن من القنوات الهلالية وأكياس التوازن إلى الدماغ. ' +
        'ويشكّل مع العصب القوقعي العصب القحفي الثامن. ' +
        'التهاب هذا العصب قد يسبب دوخة مفاجئة وشديدة.',
    },
    audio: { en: 'audio/en/vestibular_nerve.mp3', ar: 'audio/ar/vestibular_nerve.mp3' },
  },
  {
    id: 'artery',
    nodes: ['labyrinthine_artery', 'arterioles'],
    key: '5',
    en: {
      name: 'Labyrinthine artery',
      group: 'Blood supply',
      text:
        'A very thin artery that is the main blood supply of the inner ear. ' +
        'It has no backup route, so if it becomes blocked, a person can suddenly lose hearing and feel strong vertigo.',
    },
    ar: {
      name: 'الشريان التيهي',
      group: 'التروية الدموية',
      text:
        'شريان رفيع جدًا وهو المصدر الرئيسي للدم في الأذن الداخلية. ' +
        'لا يوجد له طريق بديل، لذلك إذا انسدّ قد يفقد الشخص سمعه فجأة ويشعر بدوار شديد.',
    },
    audio: { en: 'audio/en/artery.mp3', ar: 'audio/ar/artery.mp3' },
  },
];

// Meshes that become see-through in X-ray view (the bony shell), by material name in the GLB.
export const XRAY_MATERIALS = ['Anatomical'];

export const CREDIT = 'Model: "Inner ear" by R. van den Berg, Sketchfab (CC BY 4.0), modified';
