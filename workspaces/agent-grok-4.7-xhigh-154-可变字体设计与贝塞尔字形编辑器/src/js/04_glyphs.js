"use strict";

function buildBuiltinGlyphs() {
  const G = {};

  G[" "] = glyphOf(" ", 280, [], { unicode: 32, name: "space" });

  G.A = glyphOf("A", 720, [
    contourOf([
      corner(46, 0), corner(154, 0), corner(206, 156), corner(514, 156),
      corner(566, 0), corner(674, 0), corner(404, 700), corner(316, 700),
    ]),
    contourOf([
      corner(248, 248), corner(360, 548), corner(472, 248),
    ]),
  ]);
  reverseContour(G.A.contours[1]);

  G.B = glyphOf("B", 680, [
    contourOf([
      corner(78, 0), corner(78, 700), corner(348, 700),
      smooth(548, 528, 468, 700, 548, 618),
      smooth(392, 368, 548, 430, 468, 368),
      smooth(572, 186, 500, 368, 572, 278),
      smooth(360, 0, 572, 78, 468, 0),
    ]),
    contourOf([
      corner(168, 430),
      corner(338, 430),
      smooth(454, 528, 408, 430, 454, 478),
      smooth(338, 618, 454, 578, 398, 618),
      corner(168, 618),
    ]),
    contourOf([
      corner(168, 82),
      corner(348, 82),
      smooth(476, 188, 428, 82, 476, 130),
      smooth(346, 292, 476, 246, 408, 292),
      corner(168, 292),
    ]),
  ]);

  G.C = glyphOf("C", 700, [
    contourOf([
      corner(548, 548),
      smooth(360, 712, 470, 712, 228, 712),
      smooth(78, 350, 78, 562, 78, 138),
      smooth(360, -12, 228, -12, 470, -12),
      corner(548, 152),
      corner(462, 152),
      smooth(360, 78, 428, 78, 248, 78),
      smooth(168, 350, 168, 198, 168, 502),
      smooth(360, 622, 248, 622, 428, 622),
      corner(462, 548),
    ]),
  ]);

  G.D = glyphOf("D", 720, [
    contourOf([
      corner(78, 0), corner(78, 700), corner(340, 700),
      smooth(642, 350, 520, 700, 642, 560),
      smooth(340, 0, 642, 140, 520, 0),
      corner(78, 0),
    ]),
    contourOf([
      corner(168, 86),
      corner(330, 86),
      smooth(548, 350, 460, 86, 548, 200),
      smooth(330, 614, 548, 500, 460, 614),
      corner(168, 614),
    ]),
  ]);
  reverseContour(G.D.contours[1]);

  G.E = glyphOf("E", 620, [
    contourOf([
      corner(78, 0), corner(78, 700), corner(548, 700), corner(548, 618),
      corner(168, 618), corner(168, 392), corner(500, 392), corner(500, 310),
      corner(168, 310), corner(168, 82), corner(548, 82), corner(548, 0),
    ]),
  ]);

  G.F = glyphOf("F", 590, [
    contourOf([
      corner(78, 0), corner(168, 0), corner(168, 310), corner(490, 310),
      corner(490, 392), corner(168, 392), corner(168, 618), corner(530, 618),
      corner(530, 700), corner(78, 700),
    ]),
  ]);

  G.G = glyphOf("G", 740, [
    contourOf([
      corner(642, 150),
      corner(552, 150),
      corner(552, 210),
      corner(392, 210),
      corner(392, 292),
      corner(552, 292),
      corner(552, 530),
      smooth(360, 622, 428, 622, 248, 622),
      smooth(168, 350, 168, 502, 168, 198),
      smooth(360, 78, 248, 78, 428, 78),
      corner(552, 150),
      corner(642, 150),
      smooth(360, -12, 500, -12, 220, -12),
      smooth(78, 350, 78, 138, 78, 562),
      smooth(360, 712, 220, 712, 500, 712),
      corner(642, 530),
      corner(642, 150),
    ]),
  ]);

  G.H = glyphOf("H", 740, [
    contourOf([
      corner(78, 0), corner(78, 700), corner(168, 700), corner(168, 392),
      corner(572, 392), corner(572, 700), corner(662, 700), corner(662, 0),
      corner(572, 0), corner(572, 310), corner(168, 310), corner(168, 0),
    ]),
  ]);

  G.L = glyphOf("L", 580, [
    contourOf([
      corner(78, 0), corner(78, 700), corner(168, 700), corner(168, 86),
      corner(520, 86), corner(520, 0),
    ]),
  ]);

  G.O = glyphOf("O", 760, [
    ellipseContour(380, 350, 302, 362, false),
    ellipseContour(380, 350, 188, 246, true),
  ]);

  G.P = glyphOf("P", 660, [
    contourOf([
      corner(78, 0), corner(78, 700), corner(350, 700),
      smooth(572, 512, 490, 700, 572, 620),
      smooth(350, 324, 572, 400, 490, 324),
      corner(168, 324), corner(168, 0),
    ]),
    contourOf([
      corner(168, 406),
      corner(340, 406),
      smooth(478, 512, 430, 406, 478, 456),
      smooth(340, 618, 478, 568, 400, 618),
      corner(168, 618),
    ]),
  ]);
  reverseContour(G.P.contours[1]);

  G.R = glyphOf("R", 700, [
    contourOf([
      corner(78, 0), corner(78, 700), corner(348, 700),
      smooth(568, 512, 486, 700, 568, 620),
      smooth(392, 332, 568, 400, 470, 332),
      corner(590, 0), corner(486, 0), corner(312, 300),
      corner(168, 300), corner(168, 0),
    ]),
    contourOf([
      corner(168, 392),
      corner(338, 392),
      smooth(474, 512, 426, 392, 474, 450),
      smooth(338, 618, 474, 574, 396, 618),
      corner(168, 618),
    ]),
  ]);
  reverseContour(G.R.contours[1]);

  G.S = glyphOf("S", 640, [
    contourOf([
      corner(500, 168),
      smooth(318, -12, 430, 28, 176, -12),
      smooth(96, 148, 96, 48, 96, 228),
      smooth(250, 300, 96, 250, 176, 300),
      smooth(500, 430, 360, 300, 500, 360),
      smooth(548, 548, 548, 470, 548, 640),
      smooth(330, 712, 470, 670, 180, 712),
      smooth(108, 548, 108, 650, 108, 500),
      corner(190, 548),
      smooth(330, 628, 230, 628, 430, 628),
      smooth(462, 548, 462, 596, 462, 490),
      smooth(300, 400, 430, 430, 220, 370),
      smooth(178, 300, 230, 340, 178, 240),
      smooth(318, 78, 220, 78, 430, 78),
      corner(418, 168),
    ]),
  ]);

  G.T = glyphOf("T", 660, [
    contourOf([
      corner(40, 618), corner(40, 700), corner(620, 700), corner(620, 618),
      corner(375, 618), corner(375, 0), corner(285, 0), corner(285, 618),
    ]),
  ]);

  G.V = glyphOf("V", 700, [
    contourOf([
      corner(40, 700), corner(146, 700), corner(350, 120),
      corner(554, 700), corner(660, 700), corner(392, 0), corner(308, 0),
    ]),
  ]);

  G.Y = glyphOf("Y", 680, [
    contourOf([
      corner(36, 700), corner(142, 700), corner(340, 360),
      corner(538, 700), corner(644, 700), corner(385, 292),
      corner(385, 0), corner(295, 0), corner(295, 292),
    ]),
  ]);

  G.a = glyphOf("a", 560, [
    contourOf([
      corner(400, 0), corner(482, 0), corner(482, 500),
      corner(400, 500),
      smooth(250, 512, 360, 512, 150, 500),
      smooth(88, 400, 88, 470, 88, 340),
      corner(168, 400),
      smooth(250, 438, 190, 438, 330, 438),
      smooth(400, 360, 400, 410, 400, 330),
      corner(400, 300),
      smooth(230, 300, 340, 300, 150, 300),
      smooth(78, 150, 78, 250, 78, 50),
      smooth(250, -12, 140, -12, 360, -12),
      corner(400, 70),
    ]),
    contourOf([
      corner(400, 150),
      smooth(250, 78, 350, 78, 168, 78),
      smooth(168, 168, 168, 110, 168, 230),
      smooth(270, 230, 200, 230, 350, 230),
      corner(400, 230),
    ]),
  ]);

  G.b = glyphOf("b", 600, [
    contourOf([
      corner(70, 0), corner(70, 760), corner(156, 760), corner(156, 430),
      smooth(310, 512, 200, 500, 400, 512),
      smooth(530, 250, 530, 430, 530, 80),
      smooth(310, -12, 450, -12, 190, -12),
      corner(156, 70), corner(156, 0),
    ]),
    contourOf([
      corner(156, 86),
      smooth(300, 78, 200, 78, 400, 78),
      smooth(438, 250, 438, 140, 438, 370),
      smooth(300, 424, 400, 424, 200, 424),
      corner(156, 360),
    ]),
  ]);
  reverseContour(G.b.contours[1]);

  G.c = glyphOf("c", 520, [
    contourOf([
      corner(430, 392),
      smooth(270, 512, 370, 512, 150, 512),
      smooth(70, 250, 70, 412, 70, 88),
      smooth(270, -12, 150, -12, 370, -12),
      corner(430, 108),
      corner(352, 108),
      smooth(270, 70, 322, 70, 196, 70),
      smooth(156, 250, 156, 140, 156, 360),
      smooth(270, 430, 196, 430, 322, 430),
      corner(352, 392),
    ]),
  ]);

  G.d = glyphOf("d", 600, [
    contourOf([
      corner(444, 0), corner(530, 0), corner(530, 760), corner(444, 760),
      corner(444, 430),
      smooth(290, 512, 400, 500, 200, 512),
      smooth(70, 250, 70, 430, 70, 80),
      smooth(290, -12, 150, -12, 410, -12),
      corner(444, 70),
    ]),
    contourOf([
      corner(444, 86),
      smooth(300, 78, 400, 78, 200, 78),
      smooth(162, 250, 162, 140, 162, 370),
      smooth(300, 424, 200, 424, 400, 424),
      corner(444, 360),
    ]),
  ]);
  reverseContour(G.d.contours[1]);

  G.e = glyphOf("e", 540, [
    contourOf([
      corner(400, 250),
      corner(156, 250),
      smooth(168, 118, 156, 190, 156, 70),
      smooth(276, 70, 200, 70, 360, 70),
      corner(400, 118),
      corner(478, 118),
      smooth(276, -12, 400, 20, 150, -12),
      smooth(68, 250, 68, 90, 68, 410),
      smooth(276, 512, 150, 512, 400, 512),
      smooth(486, 292, 486, 420, 486, 250),
      corner(400, 292),
    ]),
    contourOf([
      corner(156, 292),
      corner(400, 292),
      smooth(392, 360, 400, 320, 360, 400),
      smooth(276, 430, 340, 430, 200, 430),
      smooth(160, 360, 160, 400, 156, 320),
    ]),
  ]);
  reverseContour(G.e.contours[1]);

  G.f = glyphOf("f", 400, [
    contourOf([
      corner(122, 0),
      corner(208, 0),
      corner(208, 418),
      corner(322, 418),
      corner(322, 500),
      corner(208, 500),
      corner(208, 636),
      smooth(276, 708, 228, 636, 324, 708),
      smooth(348, 748, 348, 724, 348, 764),
      smooth(292, 772, 332, 772, 248, 772),
      smooth(214, 736, 248, 772, 214, 708),
      corner(208, 692),
      corner(122, 692),
    ]),
  ]);

  G.g = glyphOf("g", 600, [
    contourOf([
      corner(444, 500), corner(530, 500), corner(530, 40),
      smooth(400, -188, 530, -80, 500, -188),
      smooth(180, -188, 280, -188, 100, -140),
      corner(120, -108),
      smooth(230, -108, 160, -130, 320, -108),
      smooth(444, 20, 444, -60, 444, 80),
      corner(444, 90),
      smooth(290, -8, 400, 20, 160, -8),
      smooth(70, 246, 70, 80, 70, 420),
      smooth(290, 512, 160, 512, 400, 512),
      corner(444, 430),
    ]),
    contourOf([
      corner(444, 96),
      smooth(300, 78, 400, 78, 200, 78),
      smooth(162, 246, 162, 140, 162, 360),
      smooth(300, 424, 200, 424, 400, 424),
      corner(444, 360),
    ]),
  ]);
  reverseContour(G.g.contours[1]);

  G.h = glyphOf("h", 600, [
    contourOf([
      corner(70, 0), corner(70, 760), corner(156, 760), corner(156, 400),
      smooth(300, 512, 190, 500, 400, 512),
      smooth(500, 300, 500, 450, 500, 180),
      corner(500, 0), corner(414, 0), corner(414, 300),
      smooth(300, 430, 414, 390, 200, 430),
      corner(156, 360), corner(156, 0),
    ]),
  ]);

  G.i = glyphOf("i", 280, [
    contourOf([
      corner(96, 0), corner(184, 0), corner(184, 500), corner(96, 500),
    ]),
    ellipseContour(140, 620, 52, 52, false),
  ]);

  G.m = glyphOf("m", 860, [
    contourOf([
      corner(70, 0), corner(70, 500), corner(156, 500), corner(156, 390),
      smooth(280, 512, 180, 490, 360, 512),
      smooth(400, 360, 400, 470, 400, 250),
      corner(400, 390),
      smooth(530, 512, 430, 490, 620, 512),
      smooth(760, 300, 760, 450, 760, 160),
      corner(760, 0), corner(674, 0), corner(674, 300),
      smooth(540, 430, 674, 390, 450, 430),
      corner(400, 360), corner(400, 0), corner(314, 0), corner(314, 300),
      smooth(230, 430, 314, 390, 156, 400),
      corner(156, 0),
    ]),
  ]);

  G.n = glyphOf("n", 600, [
    contourOf([
      corner(70, 0), corner(70, 500), corner(156, 500), corner(156, 390),
      smooth(300, 512, 190, 500, 400, 512),
      smooth(500, 300, 500, 450, 500, 160),
      corner(500, 0), corner(414, 0), corner(414, 300),
      smooth(300, 430, 414, 390, 200, 430),
      corner(156, 360), corner(156, 0),
    ]),
  ]);

  G.o = glyphOf("o", 580, [
    ellipseContour(290, 250, 222, 262, false),
    ellipseContour(290, 250, 128, 164, true),
  ]);

  G.p = glyphOf("p", 600, [
    contourOf([
      corner(70, -200), corner(70, 500), corner(156, 500), corner(156, 430),
      smooth(310, 512, 200, 500, 400, 512),
      smooth(530, 250, 530, 430, 530, 80),
      smooth(310, -12, 450, -12, 190, -12),
      corner(156, 70), corner(156, -200),
    ]),
    contourOf([
      corner(156, 86),
      smooth(300, 78, 200, 78, 400, 78),
      smooth(438, 250, 438, 140, 438, 370),
      smooth(300, 424, 400, 424, 200, 424),
      corner(156, 360),
    ]),
  ]);
  reverseContour(G.p.contours[1]);

  G.r = glyphOf("r", 400, [
    contourOf([
      corner(70, 0), corner(70, 500), corner(156, 500), corner(156, 390),
      smooth(280, 512, 180, 490, 360, 500),
      corner(360, 418),
      smooth(250, 430, 320, 430, 180, 420),
      corner(156, 360), corner(156, 0),
    ]),
  ]);

  G.s = glyphOf("s", 500, [
    contourOf([
      corner(400, 118),
      smooth(248, -12, 350, 20, 130, -12),
      smooth(72, 108, 72, 28, 72, 176),
      smooth(200, 214, 72, 186, 140, 214),
      smooth(392, 300, 280, 214, 392, 250),
      smooth(428, 400, 428, 340, 428, 470),
      smooth(248, 512, 360, 490, 140, 512),
      smooth(80, 400, 80, 470, 80, 350),
      corner(158, 400),
      smooth(248, 438, 180, 438, 330, 438),
      smooth(350, 392, 350, 422, 350, 352),
      smooth(230, 300, 320, 318, 160, 278),
      smooth(150, 214, 186, 246, 150, 168),
      smooth(248, 70, 170, 70, 340, 70),
      corner(328, 118),
    ]),
  ]);

  G.t = glyphOf("t", 380, [
    contourOf([
      corner(70, 418), corner(70, 500), corner(128, 500), corner(128, 640),
      corner(214, 640), corner(214, 500), corner(320, 500), corner(320, 418),
      corner(214, 418), corner(214, 110),
      smooth(250, 70, 214, 86, 290, 70),
      corner(330, 70), corner(330, 0),
      smooth(230, -8, 300, -8, 128, 20),
      corner(128, 418),
    ]),
  ]);

  G.u = glyphOf("u", 600, [
    contourOf([
      corner(70, 500),
      corner(70, 168),
      smooth(278, -12, 70, 38, 158, -12),
      smooth(500, 168, 400, -12, 500, 38),
      corner(500, 500),
      corner(414, 500),
      corner(414, 178),
      smooth(278, 78, 414, 108, 358, 78),
      smooth(156, 178, 198, 78, 156, 108),
      corner(156, 500),
    ]),
  ]);

  G.v = glyphOf("v", 540, [
    contourOf([
      corner(36, 500), corner(130, 500), corner(270, 110),
      corner(410, 500), corner(504, 500), corner(304, 0), corner(236, 0),
    ]),
  ]);

  const order = [
    "A", "B", "C", "D", "E", "F", "G", "H", "L", "O", "P", "R", "S", "T", "V", "Y",
    "a", "b", "c", "d", "e", "f", "g", "h", "i", "m", "n", "o", "p", "r", "s", "t", "u", "v",
    " ",
  ];
  for (const key of order) {
    const g = G[key];
    if (g.contours.length) normalizeGlyphWindings(g);
    const box = glyphBBox(g);
    g.lsb = Math.round(box.minX);
  }
  return { glyphs: G, order };
}

function makeBlankGlyph(key) {
  return glyphOf(key, 600, [
    rectContour(80, 0, 520, 700),
  ], { name: key });
}

function makeNotdef() {
  return glyphOf(".notdef", 600, [
    rectContour(60, 0, 540, 700),
    rectContour(120, 60, 480, 640),
  ]);
}
