// The deliberately plain, slightly clumsy line-drawn pelican from the opening canvas.
// Shared by intro and outro so the final drawing visibly returns to its first self.
// All stroke paths carry data-draw="start,end" so the intro can animate them being drawn.

export function naiveBasketBack() {
  return `
    <rect x="1072" y="626" width="132" height="86" rx="8" fill="#f3ead6" stroke="#28251f" stroke-width="6" data-draw="2.85,3.12"/>
    <path d="M1096 626 L1088 544 M1182 626 L1192 544" stroke="#28251f" stroke-width="5" stroke-linecap="round" data-draw="2.9,3.15"/>
  `;
}

export function naiveBasketFront() {
  return `
    <g fill="none" stroke="#28251f" stroke-linecap="round" stroke-linejoin="round">
      <path d="M1072 646 H1204 M1072 670 H1204 M1072 694 H1204" stroke-width="5" data-draw="3.0,3.2"/>
      <path d="M1104 630 V708 M1138 630 V708 M1172 630 V708" stroke-width="5" data-draw="3.02,3.22"/>
      <path d="M1072 710 Q1138 726 1204 710" stroke-width="6" data-draw="2.95,3.2"/>
    </g>
  `;
}

export function naivePelicanMarkup() {
  return `
    <g fill="none" stroke="#28251f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
      <!-- ground shadow is drawn separately -->
      <!-- wheels -->
      <g data-part="wheel-rear">
        <circle cx="736" cy="808" r="86" fill="#f8f2e4" stroke-width="8" data-draw="2.02,2.34"/>
        <line x1="736" y1="808" x2="736" y2="742" stroke-width="4" opacity="0.55" data-draw="2.2,2.38"/>
        <circle cx="736" cy="736" r="6" fill="#b53728" stroke="none" data-fill="2.32,2.42"/>
      </g>
      <g data-part="wheel-front">
        <circle cx="1074" cy="808" r="86" fill="#f8f2e4" stroke-width="8" data-draw="2.08,2.4"/>
        <line x1="1074" y1="808" x2="1074" y2="742" stroke-width="4" opacity="0.55" data-draw="2.26,2.44"/>
        <circle cx="1074" cy="736" r="6" fill="#b53728" stroke="none" data-fill="2.38,2.48"/>
      </g>

      <!-- frame: a few clean, slightly wonky lines -->
      <path d="M736 808 L836 664 L902 808 Z" data-draw="2.28,2.62"/>
      <path d="M836 664 L1016 664 L1028 798 L1074 808" data-draw="2.4,2.76"/>
      <path d="M902 808 L1016 664" data-draw="2.5,2.82"/>
      <path d="M902 808 L1028 798" data-draw="2.58,2.86"/>
      <path d="M836 666 L834 642 M804 640 Q834 632 864 640" data-draw="2.6,2.86"/>
      <path d="M1016 664 L1002 626 L1040 620 M1040 620 L1060 620" data-draw="2.65,2.92"/>
      <path d="M1028 798 L1038 660" stroke-width="5" data-draw="2.6,2.88"/>

      <!-- pelican body, neck, head -->
      <ellipse cx="872" cy="574" rx="136" ry="94" transform="rotate(-8 872 574)"
               fill="#fbf6ea" stroke-width="8" data-draw="2.52,2.95" data-fill="2.72,3.0"/>
      <path d="M742 582 L704 558 L734 604 L700 606" fill="#fbf6ea" stroke-width="7" data-draw="2.78,3.02" data-fill="2.95,3.05"/>
      <path d="M964 524 Q1008 492 1004 454" stroke-width="28" stroke="#fbf6ea" data-fill="2.95,3.08" data-draw="2.78,3.04"/>
      <path d="M964 524 Q1008 492 1004 454" stroke-width="7" stroke="#28251f" fill="none" data-draw="2.76,3.02"/>
      <circle cx="1012" cy="432" r="44" fill="#fbf6ea" stroke-width="8" data-draw="2.86,3.1" data-fill="3.0,3.12"/>
      <!-- crooked beak -->
      <path d="M1048 416 L1168 420 L1054 444 Z" fill="#e7b94d" stroke-width="7" data-draw="2.96,3.16" data-fill="3.06,3.2"/>
      <path d="M1054 444 L1168 420 Q1132 472 1062 466 Z" fill="#f7d77c" stroke-width="6" data-draw="3.02,3.22" data-fill="3.1,3.22"/>
      <circle cx="1030" cy="424" r="6.5" fill="#28251f" stroke="none" data-fill="3.08,3.18"/>
      <path d="M1018 407 Q1028 400 1040 406" stroke-width="4" data-draw="3.06,3.22"/>

      <!-- wing -->
      <path d="M790 562 Q860 520 932 566 Q880 620 802 606" fill="#fbf6ea" stroke-width="6" data-draw="2.88,3.12" data-fill="3.04,3.14"/>
      <path d="M820 600 Q858 590 886 578 M824 584 Q858 574 892 564" stroke-width="4" opacity="0.75" data-draw="3.02,3.2"/>
    </g>

    <!-- pedal & leg (updated when riding) -->
    <g data-part="pedal-group" stroke="#28251f" stroke-linecap="round">
      <line data-part="crank" x1="902" y1="808" x2="902" y2="774" stroke-width="7" data-draw="3.02,3.18"/>
      <line data-part="leg" x1="874" y1="642" x2="902" y2="774" stroke-width="9" data-draw="3.06,3.2"/>
      <line x1="888" y1="774" x2="924" y2="774" stroke-width="8" data-draw="3.08,3.2"/>
    </g>
  `;
}