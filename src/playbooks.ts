export type PlaySide = 'offense' | 'defense' | 'special'

export type BallAction = 'pass' | 'handoff' | 'run' | 'kick' | 'punt' | 'onside' | 'none'

export type PlayPlayer = {
  /** Standard GridironAtlas role code (QB, RB, FB, WR, TE, OT, G, C, EDGE, DT, LB, CB, S, K, P, LS, KR, PR) */
  role: string
  /** Tactical position label (e.g. X, Z, H, Y, LT, MIKE, FS, NB, GUN) */
  tag: string
  /** Pre-snap field X coordinate (0..160; endzones 0..14 and 146..160) */
  x: number
  /** Pre-snap field Y coordinate (0..100; 0=top sideline, 50=midfield hash center, 100=bottom sideline) */
  y: number
  /** Route or assignment waypoints in field coordinates [x, y][], beginning with [x, y] */
  route: [number, number][]
}

export type PlayBranch = {
  labelEn: string
  labelZh: string
  /** Route override for the highlighted/featured actor (field coords [x, y][]) */
  route: [number, number][]
  /** Ball landing / target point [x, y] for this tactical adjustment */
  ballTarget: [number, number]
  /** Optional ball flight action override */
  ballAction?: BallAction
  /** Optional specific actor index on the play's primary side */
  playerIndex?: number
  noteEn?: string
  noteZh?: string
}

export type PlayConcept = {
  id: string
  nameEn: string
  nameZh: string
  formationEn: string
  formationZh: string
  side: PlaySide
  /** Line of scrimmage X coordinate (0..160) */
  losX: number
  /** Optional 1st-down marker X coordinate */
  firstDownX?: number
  /** Default highlighted role code */
  focusRole: string
  summaryEn: string
  summaryZh: string
  /** Always 11 offensive / kicking / returning players */
  offense: PlayPlayer[]
  /** Always 11 defensive / coverage / return-defense players */
  defense: PlayPlayer[]
  /** 4 live tactical branch adjustments synced to choices A/B/C/D */
  branches: [PlayBranch, PlayBranch, PlayBranch, PlayBranch]
}

export type ResolvedPlayState = {
  play: PlayConcept
  branchIndex: number
  branch: PlayBranch
  offense: PlayPlayer[]
  defense: PlayPlayer[]
  highlightSide: 'offense' | 'defense'
  highlightIndex: number
  ballStart: [number, number]
  ballTarget: [number, number]
  ballAction: BallAction
}

const DEFENSIVE_ROLES = new Set(['EDGE', 'DT', 'LB', 'CB', 'S'])

/** Helper to create a PlayPlayer whose route always starts cleanly at [x, y] */
function p(role: string, tag: string, x: number, y: number, ...waypoints: [number, number][]): PlayPlayer {
  const route: [number, number][] = [[x, y], ...waypoints]
  if (route.length === 1) route.push([x, y])
  return { role, tag, x, y, route }
}

/** Standard 5-man offensive line block helper around (losX, centerY) */
function olPassPro(losX: number, centerY = 50): PlayPlayer[] {
  return [
    p('OT', 'LT', losX - 2.2, centerY - 9.5, [losX - 4.8, centerY - 10.5]),
    p('G', 'LG', losX - 1.5, centerY - 4.8, [losX - 3.6, centerY - 5.2]),
    p('C', 'C', losX - 1.0, centerY, [losX - 2.6, centerY]),
    p('G', 'RG', losX - 1.5, centerY + 4.8, [losX - 3.6, centerY + 5.2]),
    p('OT', 'RT', losX - 2.2, centerY + 9.5, [losX - 4.8, centerY + 10.5]),
  ]
}

/** Standard 4-2-5 Nickel shell defense helper */
function defCover3(losX: number): PlayPlayer[] {
  return [
    p('EDGE', 'LE', losX + 2.0, 39, [losX - 3.0, 41.5]),
    p('DT', '3T', losX + 1.8, 46, [losX - 2.2, 46.5]),
    p('DT', '1T', losX + 1.8, 53.5, [losX - 2.0, 53.0]),
    p('EDGE', 'RE', losX + 2.0, 61, [losX - 3.0, 58.5]),
    p('LB', 'MIKE', losX + 7.5, 45, [losX + 14, 46]),
    p('LB', 'WILL', losX + 7.5, 57, [losX + 14, 61]),
    p('CB', 'LCB', losX + 7.0, 14, [losX + 22, 14], [losX + 34, 15]),
    p('CB', 'NB', losX + 6.0, 70, [losX + 12, 76], [losX + 17, 81]),
    p('CB', 'RCB', losX + 7.0, 86, [losX + 22, 86], [losX + 34, 85]),
    p('S', 'FS', losX + 18.5, 50, [losX + 30, 50], [losX + 38, 50]),
    p('S', 'SS', losX + 12.0, 32, [losX + 14, 24], [losX + 18, 22]),
  ]
}

/** Standard Cover 2 defense helper */
function defCover2(losX: number): PlayPlayer[] {
  return [
    p('EDGE', 'LE', losX + 2.0, 39.5, [losX - 3.0, 42]),
    p('DT', 'DT', losX + 1.8, 46.5, [losX - 2.2, 47]),
    p('DT', 'NT', losX + 1.8, 53.5, [losX - 2.2, 53]),
    p('EDGE', 'RE', losX + 2.0, 60.5, [losX - 3.0, 58]),
    p('LB', 'WILL', losX + 7.2, 41, [losX + 14, 38]),
    p('LB', 'MIKE', losX + 7.2, 50, [losX + 18, 50]),
    p('LB', 'SAM', losX + 7.2, 60, [losX + 14, 64]),
    p('CB', 'LCB', losX + 4.5, 16, [losX + 9, 17], [losX + 13, 19]),
    p('CB', 'RCB', losX + 4.5, 84, [losX + 9, 83], [losX + 13, 81]),
    p('S', 'FS', losX + 18.0, 31, [losX + 31, 27], [losX + 40, 26]),
    p('S', 'SS', losX + 18.0, 69, [losX + 31, 73], [losX + 40, 74]),
  ]
}

export const NFL_PLAYS: PlayConcept[] = [
  // =========================================================================
  // OFFENSE (12 CURATED NFL CONCEPTS)
  // =========================================================================
  {
    id: 'trips-right-flood',
    nameEn: 'Trips Right Flood',
    nameZh: '右侧三接球手洪流',
    formationEn: 'Shotgun Trips Right (11 Pers.)',
    formationZh: '霰弹枪右侧三接球手（11 人员）',
    side: 'offense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'WR',
    summaryEn: 'Three-level vertical stretch to the field side overwhelming Cover 3 curl-flat defenders.',
    summaryZh: '强侧三层纵向拉伸路线，专门击穿三深区防守的边平区覆盖。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [48, 50], [49.5, 53]),
      p('RB', 'RB', 51, 44, [55, 41], [59, 39]),
      p('WR', 'X', 57.5, 14, [72, 14], [84, 24]),
      p('TE', 'Y', 56.5, 65, [62, 68], [67, 83]),
      p('WR', 'H', 56.5, 75, [72, 75], [84, 88]),
      p('WR', 'Z', 57.5, 87, [76, 87], [98, 89]),
    ],
    defense: defCover3(59),
    branches: [
      {
        labelEn: 'Deep Sail Out',
        labelZh: '中深区外切帆式',
        playerIndex: 9,
        route: [[56.5, 75], [73, 75], [86, 89]],
        ballTarget: [86, 89],
        ballAction: 'pass',
        noteEn: 'Attack the intermediate void between flat CB and deep third.',
        noteZh: '攻击角卫与深区之间的中段空当。',
      },
      {
        labelEn: 'Flat Checkdown',
        labelZh: '近侧平区安全点',
        playerIndex: 8,
        route: [[56.5, 65], [62, 69], [68, 85]],
        ballTarget: [68, 85],
        ballAction: 'pass',
        noteEn: 'Take guaranteed yards when the flat defender sinks deep.',
        noteZh: '平区防守后撤时果断短传推进。',
      },
      {
        labelEn: 'Clearout Go Shot',
        labelZh: '外侧纵深直插',
        playerIndex: 10,
        route: [[57.5, 87], [78, 88], [104, 88]],
        ballTarget: [104, 88],
        ballAction: 'pass',
        noteEn: 'Alert outside fade if the corner squats on the sail route.',
        noteZh: '若外侧角卫前压盯防帆式路线，直接打击纵深。',
      },
      {
        labelEn: 'Backside Dig Read',
        labelZh: '弱侧中路内切',
        playerIndex: 7,
        route: [[57.5, 14], [73, 14], [79, 44]],
        ballTarget: [79, 44],
        ballAction: 'pass',
        noteEn: 'Reset back inside against heavy trips rotation.',
        noteZh: '防守整体偏向强侧时转攻弱侧中路内切。',
      },
    ],
  },
  {
    id: 'mesh-shallow-cross',
    nameEn: 'Mesh Shallow Cross',
    nameZh: '交叉浅传网格',
    formationEn: 'Shotgun Doubles (11 Pers.)',
    formationZh: '霰弹枪对称双接球手（11 人员）',
    side: 'offense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'TE',
    summaryEn: 'Twin opposite shallow crossers create natural man-coverage rubs with a sit-down settle vs zone.',
    summaryZh: '双向浅层交叉路线制造天然人盯人掩护，遇区域防守则在空当急停接球。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [48.5, 50], [49.5, 50]),
      p('RB', 'RB', 51, 56, [55, 67], [65, 84], [82, 87]),
      p('WR', 'X', 57.5, 14, [74, 14], [91, 28]),
      p('WR', 'H', 56.5, 29, [63, 33], [65, 52], [68, 72]),
      p('TE', 'Y', 57.0, 65, [64, 60], [66, 46], [69, 28]),
      p('WR', 'Z', 57.5, 86, [73, 86], [76, 62]),
    ],
    defense: [
      p('EDGE', 'LE', 61, 39, [56, 41.5]),
      p('DT', '3T', 60.8, 46, [56.8, 46.5]),
      p('DT', '1T', 60.8, 53.5, [57, 53]),
      p('EDGE', 'RE', 61, 61, [56, 58.5]),
      p('LB', 'WILL', 65.5, 44, [66, 53], [68, 63]),
      p('LB', 'MIKE', 65.5, 56, [66, 46], [68, 36]),
      p('CB', 'LCB', 63.5, 14, [74, 15], [89, 28]),
      p('CB', 'NB', 63.5, 29, [65, 37], [67, 58]),
      p('CB', 'RCB', 63.5, 86, [73, 85], [76, 66]),
      p('S', 'SS', 67.5, 65, [67, 56], [68, 40]),
      p('S', 'FS', 77, 50, [84, 48], [89, 46]),
    ],
    branches: [
      {
        labelEn: 'TE Mesh Crossing',
        labelZh: '近端锋交叉穿越',
        playerIndex: 9,
        route: [[57.0, 65], [64, 58], [66, 44], [71, 26]],
        ballTarget: [71, 26],
        ballAction: 'pass',
        noteEn: 'Run full speed across the formation to outrun trailing man coverage.',
        noteZh: '全速横向穿越摆脱人盯人追防。',
      },
      {
        labelEn: 'Zone Sit-Down',
        labelZh: '区域防守中路急停',
        playerIndex: 9,
        route: [[57.0, 65], [65, 58], [67, 50]],
        ballTarget: [67, 50],
        ballAction: 'pass',
        noteEn: 'Throttle down in the soft spot between hook linebackers.',
        noteZh: '在线卫之间的区域空当果断急停要球。',
      },
      {
        labelEn: 'RB Wheel Shot',
        labelZh: '跑卫边线轮式深插',
        playerIndex: 6,
        route: [[51, 56], [56, 70], [66, 86], [88, 88]],
        ballTarget: [88, 88],
        ballAction: 'pass',
        noteEn: 'Hit the running back wheel when LBs collapse on the mesh.',
        noteZh: '线卫被浅交叉吸引时直传边线轮式跑卫。',
      },
      {
        labelEn: 'Post Over Top',
        labelZh: '中深区斜插柱式',
        playerIndex: 7,
        route: [[57.5, 14], [75, 14], [95, 34]],
        ballTarget: [95, 34],
        ballAction: 'pass',
        noteEn: 'Take the high-low deep post over single-high safety.',
        noteZh: '单安全卫前提时打击高空柱式路线。',
      },
    ],
  },
  {
    id: 'four-verts-cover2',
    nameEn: 'Four Verticals vs Cover 2',
    nameZh: '四纵深打击双深区',
    formationEn: 'Shotgun 2x2 Spread (11 Pers.)',
    formationZh: '霰弹枪 2×2 散开阵型（11 人员）',
    side: 'offense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'QB',
    summaryEn: 'Four vertical stems force two high safeties to defend four lanes, opening the inside seam void.',
    summaryZh: '四条纵深路线迫使双深区安全卫顾此失彼，直接撕裂中路接缝走廊。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [48, 50], [49, 50]),
      p('RB', 'RB', 51, 44, [57, 46], [64, 49]),
      p('WR', 'X', 57.5, 13, [76, 13], [102, 13]),
      p('WR', 'H', 56.5, 32, [74, 34], [98, 41]),
      p('TE', 'Y', 57.0, 66, [74, 64], [98, 57]),
      p('WR', 'Z', 57.5, 87, [76, 87], [102, 87]),
    ],
    defense: defCover2(59),
    branches: [
      {
        labelEn: 'Left Seam Bender',
        labelZh: '左槽内折接缝',
        playerIndex: 8,
        route: [[56.5, 32], [75, 35], [96, 44]],
        ballTarget: [96, 44],
        ballAction: 'pass',
        noteEn: 'Bend away from the deep-half safety into the middle void.',
        noteZh: '避开半区安全卫，斜切进入中路纵深空当。',
      },
      {
        labelEn: 'RB Checkdown Sit',
        labelZh: '跑卫中路短传',
        playerIndex: 6,
        route: [[51, 44], [58, 47], [65, 50]],
        ballTarget: [65, 50],
        ballAction: 'pass',
        noteEn: 'Take the underneath checkdown if the Mike carries the seam.',
        noteZh: '中线卫深撤补位接缝时传给跑卫短点。',
      },
      {
        labelEn: 'TE Right Seam',
        labelZh: '近端锋右侧接缝',
        playerIndex: 9,
        route: [[57.0, 66], [76, 63], [98, 56]],
        ballTarget: [98, 56],
        ballAction: 'pass',
        noteEn: 'Split the safety and Mike linebacker down the right hash.',
        noteZh: '沿右侧哈希线穿透安全卫与中线卫之间。',
      },
      {
        labelEn: 'Hole Shot Sideline',
        labelZh: '边线窗口快传',
        playerIndex: 7,
        route: [[57.5, 13], [74, 12], [86, 11]],
        ballTarget: [86, 11],
        ballAction: 'pass',
        noteEn: 'Layer the ball into the Cover 2 honey hole behind the flat corner.',
        noteZh: '越过平区角卫精准抛入边线空当窗口。',
      },
    ],
  },
  {
    id: 'inside-zone-read',
    nameEn: 'Inside Zone Read',
    nameZh: '内侧区域阅读冲球',
    formationEn: 'Shotgun Split Offset (11 Pers.)',
    formationZh: '霰弹枪偏置跑卫阵型（11 人员）',
    side: 'offense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'RB',
    summaryEn: 'OL zone-steps right while the QB reads the unblocked backside edge defender for handoff or keeper.',
    summaryZh: '进攻锋线整体向右区域推进，四分卫阅读弱侧未封锁端锋决定交球或自跑。',
    offense: [
      p('OT', 'LT', 57.2, 40.5, [62, 43]),
      p('G', 'LG', 57.6, 45.2, [63, 47.5]),
      p('C', 'C', 58.0, 50.0, [63.5, 52]),
      p('G', 'RG', 57.6, 54.8, [63, 57]),
      p('OT', 'RT', 57.2, 59.5, [62, 62]),
      p('QB', 'QB', 51, 50, [54.5, 49], [56, 46]),
      p('RB', 'RB', 51, 57, [55.5, 52], [65, 53], [78, 52]),
      p('WR', 'X', 57.5, 14, [66, 18], [72, 22]),
      p('WR', 'H', 56.5, 29, [66, 33], [74, 34]),
      p('TE', 'Y', 57.2, 65.5, [63, 68], [67, 69]),
      p('WR', 'Z', 57.5, 86, [68, 82], [75, 79]),
    ],
    defense: [
      p('EDGE', 'LE', 61, 38.5, [55.5, 43], [53, 47]),
      p('DT', '3T', 60.8, 45.5, [61.5, 47]),
      p('DT', '1T', 60.8, 53.5, [62, 55]),
      p('EDGE', 'RE', 61, 63, [62, 65]),
      p('LB', 'WILL', 66.5, 44, [64, 48]),
      p('LB', 'MIKE', 66.5, 55, [64.5, 56]),
      p('CB', 'LCB', 65, 15, [67, 19]),
      p('CB', 'NB', 65, 30, [66, 33]),
      p('CB', 'RCB', 65, 85, [67, 81]),
      p('S', 'FS', 76, 44, [72, 48]),
      p('S', 'SS', 73, 66, [69, 62]),
    ],
    branches: [
      {
        labelEn: 'Frontside A-Gap Press',
        labelZh: '强侧 A 区直插',
        playerIndex: 6,
        route: [[51, 57], [55.5, 52], [65, 53.5], [79, 53]],
        ballTarget: [79, 53],
        ballAction: 'handoff',
        noteEn: 'Press the guard hip and hit the frontside crease vertically.',
        noteZh: '紧贴护锋外侧加速穿透强侧通道。',
      },
      {
        labelEn: 'Backside Cutback',
        labelZh: '弱侧反切通道',
        playerIndex: 6,
        route: [[51, 57], [55.5, 52], [62, 51], [74, 42]],
        ballTarget: [74, 42],
        ballAction: 'handoff',
        noteEn: 'One-cut back against over-pursuing linebackers.',
        noteZh: '线卫过度横移时一步蹬地反切弱侧。',
      },
      {
        labelEn: 'QB Pull Keeper',
        labelZh: '四分卫自跑突围',
        playerIndex: 5,
        route: [[51, 50], [54.5, 48], [62, 37], [77, 30]],
        ballTarget: [77, 30],
        ballAction: 'run',
        noteEn: 'Pull the mesh when the backside edge crashes down on the RB.',
        noteZh: '弱侧端锋内收追跑卫时，四分卫果断自跑外侧。',
      },
      {
        labelEn: 'RPO Glance Slant',
        labelZh: 'RPO 快速内斜传',
        playerIndex: 8,
        route: [[56.5, 29], [65, 29], [75, 40]],
        ballTarget: [75, 40],
        ballAction: 'pass',
        noteEn: 'Pull and fire the slot slant if the overhang LB steps into the box.',
        noteZh: '外线卫前压补防冲球时立刻快传槽位斜线。',
      },
    ],
  },
  {
    id: 'pa-bootleg-dagger',
    nameEn: 'PA Bootleg Dagger',
    nameZh: '假跑真传靴式匕首',
    formationEn: 'Under-Center Singleback (12 Pers.)',
    formationZh: '中锋后单跑卫阵型（12 人员）',
    side: 'offense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'QB',
    summaryEn: 'Hard outside-zone run fake freezes linebackers before the QB boots out into a deep dig & clearout seam.',
    summaryZh: '逼真外侧冲球假动作冻结线卫，四分卫顺势裸靴外拉打击深区横切匕首路线。',
    offense: [
      p('OT', 'LT', 57.2, 40.5, [59, 44]),
      p('G', 'LG', 57.6, 45.2, [59.5, 49]),
      p('C', 'C', 58.0, 50.0, [60, 53.5]),
      p('G', 'RG', 57.6, 54.8, [60, 58.5]),
      p('OT', 'RT', 57.2, 59.5, [60, 63]),
      p('QB', 'QB', 55.2, 50, [52, 52], [49, 44], [52, 34]),
      p('RB', 'RB', 49, 50, [54, 57], [59, 64]),
      p('WR', 'X', 57.5, 14, [78, 14], [91, 44]),
      p('TE', 'Y', 57.2, 35, [68, 36], [89, 32]),
      p('TE', 'U', 57.2, 65, [62, 54], [65, 36], [70, 22]),
      p('WR', 'Z', 57.5, 86, [75, 86], [95, 76]),
    ],
    defense: defCover3(59),
    branches: [
      {
        labelEn: 'Dagger Deep Dig',
        labelZh: '匕首深区横切',
        playerIndex: 7,
        route: [[57.5, 14], [79, 14], [83, 45]],
        ballTarget: [83, 45],
        ballAction: 'pass',
        noteEn: 'Clear out the safety with the seam and hit the dig right behind the LBs.',
        noteZh: '接缝牵制安全卫后，在线卫身后精准传给横切接球手。',
      },
      {
        labelEn: 'Leak Flat TE',
        labelZh: '反穿平区近端锋',
        playerIndex: 9,
        route: [[57.2, 65], [61, 51], [65, 34], [72, 19]],
        ballTarget: [72, 19],
        ballAction: 'pass',
        noteEn: 'Easy bootleg throw in the flat when LBs bite hard on the run fake.',
        noteZh: '线卫被假跑骗动后轻松短传反穿近端锋。',
      },
      {
        labelEn: 'Deep Seam Shot',
        labelZh: '纵深接缝长传',
        playerIndex: 8,
        route: [[57.2, 35], [76, 34], [98, 29]],
        ballTarget: [98, 29],
        ballAction: 'pass',
        noteEn: 'Unleash deep if the free safety jumps the crosser.',
        noteZh: '自由安全卫下沉盯防横切时直接长传纵深。',
      },
      {
        labelEn: 'QB Boot Scramble',
        labelZh: '四分卫边线推进',
        playerIndex: 5,
        route: [[55.2, 50], [50, 44], [55, 29], [72, 22]],
        ballTarget: [72, 22],
        ballAction: 'run',
        noteEn: 'Turn the corner for the first down when containment loses leverage.',
        noteZh: '对方边缘封锁失位时四分卫顺势加速拿首攻。',
      },
    ],
  },
  {
    id: 'bunch-spacing',
    nameEn: 'Bunch Spacing',
    nameZh: '密集簇阵空间拉扯',
    formationEn: 'Shotgun Tight Bunch Right (11 Pers.)',
    formationZh: '霰弹枪右侧紧缩簇阵（11 人员）',
    side: 'offense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'WR',
    summaryEn: 'Compressed 3-receiver bunch defeats press coverage and distributes five horizontal underneath windows.',
    summaryZh: '三名接球手紧缩站位化解贴身逼防，横向铺开五个高命中率短传窗口。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [48.5, 50], [49.5, 51]),
      p('RB', 'RB', 51, 44, [55, 32], [63, 21]),
      p('WR', 'X', 57.5, 14, [66, 14], [69, 25]),
      p('TE', 'Y', 57.2, 68, [69, 68], [76, 61]),
      p('WR', 'H', 55.2, 73, [64, 73], [67, 86]),
      p('WR', 'Z', 55.2, 79, [73, 79], [86, 89]),
    ],
    defense: defCover3(59),
    branches: [
      {
        labelEn: 'Point Snag Sit',
        labelZh: '顶点急停支点',
        playerIndex: 8,
        route: [[57.2, 68], [67, 67], [68, 60]],
        ballTarget: [68, 60],
        ballAction: 'pass',
        noteEn: 'Settle inside the flat defender for a quick rhythm strike.',
        noteZh: '在平区防守者内侧急停，快速节奏出球。',
      },
      {
        labelEn: 'Speed Out Flat',
        labelZh: '快速外切平区',
        playerIndex: 9,
        route: [[55.2, 73], [62, 74], [68, 88]],
        ballTarget: [68, 88],
        ballAction: 'pass',
        noteEn: 'Out-leverage the nickel defender to the perimeter.',
        noteZh: '抢占外侧身位攻击边线平区。',
      },
      {
        labelEn: 'Corner Over Top',
        labelZh: '外侧角旗纵深',
        playerIndex: 10,
        route: [[55.2, 79], [73, 78], [89, 91]],
        ballTarget: [89, 91],
        ballAction: 'pass',
        noteEn: 'Punish trap coverage with the deep corner route from #3.',
        noteZh: '防守前压抢短时直攻外侧角旗深点。',
      },
      {
        labelEn: 'Backside Slant-Flat',
        labelZh: '弱侧斜线平区组合',
        playerIndex: 7,
        route: [[57.5, 14], [65, 14], [74, 29]],
        ballTarget: [74, 29],
        ballAction: 'pass',
        noteEn: 'Work the isolated backside corner 1-on-1.',
        noteZh: '抓住弱侧单挑角卫的优势快速斜切。',
      },
    ],
  },
  {
    id: 'counter-trey',
    nameEn: 'Counter Trey',
    nameZh: '经典反跑双拉阻挡',
    formationEn: 'Pistol Two-Back (21 Pers.)',
    formationZh: '手枪双后卫强力阵型（21 人员）',
    side: 'offense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'G',
    summaryEn: 'Backside guard kicks out the edge while the H-back wraps through the C-gap to spring a power cutback.',
    summaryZh: '弱侧护锋拉动撞开端锋，全卫紧随钻入 C 区清扫线卫，打开强力反跑通道。',
    offense: [
      p('OT', 'LT', 57.2, 40.5, [61.5, 43]),
      p('G', 'LG', 57.6, 45.2, [55.5, 51], [59.5, 62], [63.5, 66]),
      p('C', 'C', 58.0, 50.0, [61.5, 48]),
      p('G', 'RG', 57.6, 54.8, [62.5, 52.5]),
      p('OT', 'RT', 57.2, 59.5, [62.5, 57]),
      p('QB', 'QB', 53, 50, [52, 52]),
      p('RB', 'RB', 47.5, 50, [51, 46], [56, 54], [66, 62], [80, 64]),
      p('FB', 'H', 55.2, 36.5, [55.5, 48], [60.5, 59], [67, 61]),
      p('TE', 'Y', 57.2, 65.5, [63, 62]),
      p('WR', 'X', 57.5, 14, [66, 17]),
      p('WR', 'Z', 57.5, 86, [68, 82]),
    ],
    defense: [
      p('EDGE', 'LE', 61, 39, [58, 43]),
      p('DT', '3T', 60.8, 46, [61, 48]),
      p('DT', '1T', 60.8, 54, [61.5, 53]),
      p('EDGE', 'RE', 61, 65.5, [61.5, 66]),
      p('LB', 'WILL', 66.5, 42, [65, 52]),
      p('LB', 'MIKE', 66.5, 52, [66, 59]),
      p('LB', 'SAM', 66.5, 64, [66, 63]),
      p('CB', 'LCB', 65, 15, [67, 17]),
      p('CB', 'RCB', 65, 85, [67, 81]),
      p('S', 'FS', 76, 46, [72, 54]),
      p('S', 'SS', 73, 68, [68, 66]),
    ],
    branches: [
      {
        labelEn: 'Kick-Out & Wrap',
        labelZh: '拉动撞开与包抄',
        playerIndex: 1,
        route: [[57.6, 45.2], [55.5, 51], [60, 62], [64, 67]],
        ballTarget: [80, 64],
        ballAction: 'handoff',
        noteEn: 'Kick the EMOL outside so the wrapper and RB hit inside the C-gap.',
        noteZh: '将外沿防守者顶出外侧，留出宽阔 C 区通道。',
      },
      {
        labelEn: 'Log Block Bounce',
        labelZh: '内封外绕加速',
        playerIndex: 1,
        route: [[57.6, 45.2], [55.5, 52], [61, 63], [65, 61]],
        ballTarget: [79, 73],
        ballAction: 'handoff',
        noteEn: 'Seal a wrong-arming edge inside and bounce the back outside.',
        noteZh: '对方端锋内切反撞时将其封在内侧，跑卫绕外加速。',
      },
      {
        labelEn: 'Frontside A-Gap Hit',
        labelZh: '强侧内切快冲',
        playerIndex: 6,
        route: [[47.5, 50], [52, 49], [62, 55], [76, 56]],
        ballTarget: [76, 56],
        ballAction: 'handoff',
        noteEn: 'Hit vertically behind the down-blocking RG when the Mike over-scrapes.',
        noteZh: '中线卫过早外移时直接直插内侧缺口。',
      },
      {
        labelEn: 'Counter Boot Fake',
        labelZh: '反跑假动作回传',
        playerIndex: 8,
        route: [[57.2, 65.5], [63, 62], [75, 48]],
        ballTarget: [75, 48],
        ballAction: 'pass',
        noteEn: 'Slip the TE off the down-block into the vacated middle seam.',
        noteZh: '近端锋假装内挡后顺势溜出中路接球。',
      },
    ],
  },
  {
    id: 'stick-nod',
    nameEn: 'Stick Nod',
    nameZh: '急停假动作纵深变向',
    formationEn: 'Shotgun Trips Open (11 Pers.)',
    formationZh: '霰弹枪开放三接球手（11 人员）',
    side: 'offense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'TE',
    summaryEn: 'Sells the quick-game Stick hitch at 6 yards before snapping vertically up the seam past a biting linebacker.',
    summaryZh: '6 码处做出逼真急停假动作诱骗线卫前扑，随后瞬间重启冲入纵深接缝。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [48, 50], [49.5, 51]),
      p('RB', 'RB', 51, 44, [55, 43], [59, 43]),
      p('WR', 'X', 57.5, 14, [73, 14], [76, 26]),
      p('TE', 'Y', 57.0, 64, [66, 65], [65, 67], [84, 62], [99, 59]),
      p('WR', 'H', 56.0, 76, [62, 81], [67, 89]),
      p('WR', 'Z', 57.5, 88, [77, 88], [97, 89]),
    ],
    defense: defCover3(59),
    branches: [
      {
        labelEn: 'Double-Move Seam',
        labelZh: '二次变向冲接缝',
        playerIndex: 8,
        route: [[57.0, 64], [66, 65], [65.2, 66.8], [84, 61], [100, 58]],
        ballTarget: [100, 58],
        ballAction: 'pass',
        noteEn: 'Pump the stick, then burst behind the flat-footed hook defender.',
        noteZh: '假动作虚晃线卫后高速直插深区接缝。',
      },
      {
        labelEn: 'Original Quick Stick',
        labelZh: '原版快速急停',
        playerIndex: 8,
        route: [[57.0, 64], [66, 65], [67, 68]],
        ballTarget: [67, 68],
        ballAction: 'pass',
        noteEn: 'Convert to quick stick if the defense plays off coverage.',
        noteZh: '防守退守过深时直接转化为短传急停。',
      },
      {
        labelEn: 'Shoot Flat Dump',
        labelZh: '边线平区快传',
        playerIndex: 9,
        route: [[56.0, 76], [61, 82], [68, 90]],
        ballTarget: [68, 90],
        ballAction: 'pass',
        noteEn: 'Take the perimeter outlet when the defense stays deep.',
        noteZh: '对方守住深区时果断传给边线平区。',
      },
      {
        labelEn: 'Backside Slant Alert',
        labelZh: '弱侧快速斜切',
        playerIndex: 7,
        route: [[57.5, 14], [66, 14], [78, 28]],
        ballTarget: [78, 28],
        ballAction: 'pass',
        noteEn: 'Hit the isolated backside receiver vs off-man corner.',
        noteZh: '利用弱侧宽松人盯人快速斜传推进。',
      },
    ],
  },
  {
    id: 'rz-fade-slant',
    nameEn: 'Red Zone Fade / Slant',
    nameZh: '红区高抛与内斜双威胁',
    formationEn: 'Red Zone 2x2 Tight (11 Pers.)',
    formationZh: '红区 2×2 紧缩阵型（11 人员）',
    side: 'offense',
    losX: 112,
    firstDownX: 124,
    focusRole: 'WR',
    summaryEn: 'Compressed red-zone leverage attack pairing a back-shoulder corner fade with a quick inside pick-slant.',
    summaryZh: '红区短距离空间施压，将后肩角旗高抛球与快速掩护内斜路线精准结合。',
    offense: [
      ...olPassPro(112),
      p('QB', 'QB', 105, 50, [103.5, 50], [104.5, 50]),
      p('RB', 'RB', 105, 56, [110, 62], [116, 72]),
      p('WR', 'X', 110.5, 16, [122, 13], [142, 11]),
      p('WR', 'H', 109.5, 29, [116, 29], [128, 43]),
      p('TE', 'Y', 110.2, 65, [119, 65], [134, 54]),
      p('WR', 'Z', 110.5, 84, [123, 86], [142, 88]),
    ],
    defense: [
      p('EDGE', 'LE', 114, 39.5, [109, 42]),
      p('DT', 'DT', 113.8, 46.5, [110, 47]),
      p('DT', 'NT', 113.8, 53.5, [110, 53]),
      p('EDGE', 'RE', 114, 60.5, [109, 58]),
      p('LB', 'WILL', 118.5, 44, [124, 43]),
      p('LB', 'MIKE', 118.5, 56, [124, 57]),
      p('CB', 'LCB', 115, 17, [126, 14], [140, 12]),
      p('CB', 'NB', 115.5, 29, [122, 34], [129, 44]),
      p('CB', 'RCB', 115, 83, [126, 85], [140, 87]),
      p('S', 'FS', 127, 37, [136, 32]),
      p('S', 'SS', 127, 65, [136, 68]),
    ],
    branches: [
      {
        labelEn: 'Back-Shoulder Fade',
        labelZh: '后肩高抛角旗',
        playerIndex: 7,
        route: [[110.5, 16], [124, 13], [144, 11]],
        ballTarget: [144, 11],
        ballAction: 'pass',
        noteEn: 'Drop the fade over outside leverage to the front pylon.',
        noteZh: '抓住外侧单挑优势抛向端区前角旗。',
      },
      {
        labelEn: 'Quick Rub Slant',
        labelZh: '掩护快速内斜',
        playerIndex: 8,
        route: [[109.5, 29], [116, 29], [129, 45]],
        ballTarget: [129, 45],
        ballAction: 'pass',
        noteEn: 'Fire immediately inside off the slot pick against press man.',
        noteZh: '借掩护甩开贴身人盯人，果断内斜快传。',
      },
      {
        labelEn: 'TE Goal-Line Post',
        labelZh: '近端锋端区柱式',
        playerIndex: 9,
        route: [[110.2, 65], [121, 64], [139, 52]],
        ballTarget: [139, 52],
        ballAction: 'pass',
        noteEn: 'Use TE size down the middle against two-high spacing.',
        noteZh: '利用近端锋身高优势攻击双安全卫中缝。',
      },
      {
        labelEn: 'RB Swing Pylon',
        labelZh: '跑卫外摆冲端区',
        playerIndex: 6,
        route: [[105, 56], [110, 74], [124, 88], [139, 90]],
        ballTarget: [139, 90],
        ballAction: 'pass',
        noteEn: 'Dump out to the RB racing to the right pylon.',
        noteZh: '短传外摆跑卫冲刺右侧端区角旗。',
      },
    ],
  },
  {
    id: 'screen-tunnel',
    nameEn: 'Screen Tunnel',
    nameZh: '宽屏隧道短传',
    formationEn: 'Shotgun 3x1 Spread (11 Pers.)',
    formationZh: '霰弹枪 3×1 散开阵型（11 人员）',
    side: 'offense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'OT',
    summaryEn: 'Invited rush clears the front as the LT and LG release outside to escort the WR up a protected alley.',
    summaryZh: '故意放行冲传手，左截锋与左护锋迅速外拉筑起阻挡走廊护送接球手推进。',
    offense: [
      p('OT', 'LT', 57.2, 40.5, [54, 37], [60, 26], [69, 22]),
      p('G', 'LG', 57.6, 45.2, [55, 42], [63, 30], [74, 24]),
      p('C', 'C', 58.0, 50.0, [56, 48], [62, 42]),
      p('G', 'RG', 57.6, 54.8, [55.5, 55]),
      p('OT', 'RT', 57.2, 59.5, [55, 60]),
      p('QB', 'QB', 51, 50, [47, 48], [48, 45]),
      p('RB', 'RB', 51, 56, [55, 60], [60, 66]),
      p('WR', 'X', 57.5, 14, [61, 15], [57, 21], [67, 23], [84, 19]),
      p('WR', 'H', 56.5, 29, [66, 22], [75, 17]),
      p('TE', 'Y', 57.0, 66, [68, 66], [82, 62]),
      p('WR', 'Z', 57.5, 86, [75, 86], [92, 86]),
    ],
    defense: [
      p('EDGE', 'LE', 61, 39, [52, 44]),
      p('DT', '3T', 60.8, 46, [54, 47]),
      p('DT', '1T', 60.8, 53.5, [56, 53]),
      p('EDGE', 'RE', 61, 61, [54, 58]),
      p('LB', 'WILL', 66, 43, [63, 33], [66, 25]),
      p('LB', 'MIKE', 66, 56, [65, 44]),
      p('CB', 'LCB', 65, 14, [66, 17]),
      p('CB', 'NB', 65, 29, [67, 24]),
      p('CB', 'RCB', 65, 86, [76, 86]),
      p('S', 'FS', 77, 46, [74, 30]),
      p('S', 'SS', 74, 68, [72, 60]),
    ],
    branches: [
      {
        labelEn: 'Tunnel Alley Burst',
        labelZh: '隧道走廊提速',
        playerIndex: 7,
        route: [[57.5, 14], [61, 15], [56.5, 21], [69, 23], [87, 19]],
        ballTarget: [57, 21],
        ballAction: 'pass',
        noteEn: 'Catch behind the wall and accelerate cleanly through the tunnel.',
        noteZh: '在锋线护墙后接球并顺通道直线加速。',
      },
      {
        labelEn: 'Bounce Outside Wall',
        labelZh: '外绕边线突破',
        playerIndex: 7,
        route: [[57.5, 14], [61, 15], [56.5, 21], [66, 14], [83, 10]],
        ballTarget: [56.5, 21],
        ballAction: 'pass',
        noteEn: 'Bounce to the sideline if the overhang crashes inside.',
        noteZh: '防守者内收时果断加速外绕边线。',
      },
      {
        labelEn: 'Slip-Screen Pump Fake',
        labelZh: '假短屏直攻深区',
        playerIndex: 8,
        route: [[56.5, 29], [64, 24], [82, 18], [99, 15]],
        ballTarget: [99, 15],
        ballAction: 'pass',
        noteEn: 'Pump the tunnel screen to freeze the corner and hit the wheel.',
        noteZh: '假动作虚晃短传，直塞深区边线轮式接球手。',
      },
      {
        labelEn: 'Backside Seam Escape',
        labelZh: '弱侧接缝应急点',
        playerIndex: 9,
        route: [[57.0, 66], [70, 65], [84, 58]],
        ballTarget: [84, 58],
        ballAction: 'pass',
        noteEn: 'Abort screen if DL smells the setup and hit the backside TE.',
        noteZh: '对方识破短传陷阱时立刻转传弱侧近端锋。',
      },
    ],
  },
  {
    id: 'hail-mary',
    nameEn: 'Hail Mary',
    nameZh: '万福玛利亚终场长传',
    formationEn: 'Shotgun Max-Protect Trips Right (11 Pers.)',
    formationZh: '霰弹枪强保护三纵深（11 人员）',
    side: 'offense',
    losX: 74,
    firstDownX: 146,
    focusRole: 'WR',
    summaryEn: 'Six-man max protection buys time for three stacked receivers to flood the endzone jump-ball zone.',
    summaryZh: '六人极限保护争取时间，三名接球手叠冲端区制造高空争球与补点接应。',
    offense: [
      ...olPassPro(74),
      p('QB', 'QB', 65, 50, [60, 50], [62, 52]),
      p('RB', 'RB', 66, 44, [69, 41], [70, 40]),
      p('WR', 'X', 72.5, 16, [104, 22], [140, 36]),
      p('WR', 'H', 71.5, 71, [108, 66], [148, 56]),
      p('TE', 'Y', 72.0, 63, [105, 58], [139, 53]),
      p('WR', 'Z', 72.5, 86, [108, 78], [149, 63]),
    ],
    defense: [
      p('EDGE', 'LE', 76, 40, [69, 43]),
      p('DT', 'NT', 75.8, 50, [71, 50]),
      p('EDGE', 'RE', 76, 60, [69, 57]),
      p('LB', 'MIKE', 86, 44, [104, 42]),
      p('LB', 'WILL', 86, 58, [104, 58]),
      p('CB', 'LCB', 96, 18, [132, 26], [144, 34]),
      p('CB', 'NB', 96, 66, [134, 56], [146, 54]),
      p('CB', 'RCB', 96, 84, [136, 72], [148, 64]),
      p('S', 'FS', 112, 36, [142, 42]),
      p('S', 'SS', 112, 62, [144, 58]),
      p('S', 'DIME', 120, 50, [149, 52]),
    ],
    branches: [
      {
        labelEn: 'High-Point Endzone',
        labelZh: '端区高点争球',
        playerIndex: 10,
        route: [[72.5, 86], [112, 74], [149, 61]],
        ballTarget: [149, 61],
        ballAction: 'pass',
        noteEn: 'Attack the back-right jump-ball cluster at peak elevation.',
        noteZh: '在最高点起跳争抢端区右侧高空长传。',
      },
      {
        labelEn: 'Tip-Drill Trailer',
        labelZh: '后点补球拖尾',
        playerIndex: 9,
        route: [[72.0, 63], [105, 58], [139, 54]],
        ballTarget: [139, 54],
        ballAction: 'pass',
        noteEn: 'Trail 5 yards short of the pile to catch deflected tips.',
        noteZh: '拖后五码准备接住争抢弹出的偏转球。',
      },
      {
        labelEn: 'Backside Post Iso',
        labelZh: '弱侧孤立柱式',
        playerIndex: 7,
        route: [[72.5, 16], [108, 22], [147, 36]],
        ballTarget: [147, 36],
        ballAction: 'pass',
        noteEn: 'Attack the backside if the prevent defense overloads right.',
        noteZh: '防止深区整体偏右时改攻弱侧孤立端区。',
      },
      {
        labelEn: 'Underneath Lateral',
        labelZh: '中路回传接力',
        playerIndex: 8,
        route: [[71.5, 71], [95, 65], [112, 52]],
        ballTarget: [112, 52],
        ballAction: 'pass',
        noteEn: 'Catch in front of prevent defenders to trigger hook-and-ladder.',
        noteZh: '在深区防线前方接球发动横传接力推进。',
      },
    ],
  },
  {
    id: 'two-minute-out',
    nameEn: 'Two-Minute Out',
    nameZh: '两分钟边线停表外切',
    formationEn: 'Shotgun 2x2 Hurry-Up (11 Pers.)',
    formationZh: '霰弹枪 2×2 抢攻停表阵型（11 人员）',
    side: 'offense',
    losX: 74,
    firstDownX: 86,
    focusRole: 'WR',
    summaryEn: 'Clock-stopping sideline speed-outs and deep comebacks designed to step cleanly out of bounds.',
    summaryZh: '争分夺秒的边线快速外切与深区回折路线，接球后立刻出界停表。',
    offense: [
      ...olPassPro(74),
      p('QB', 'QB', 66, 50, [63.5, 50], [64.5, 50]),
      p('RB', 'RB', 66, 56, [72, 62], [79, 76]),
      p('WR', 'X', 72.5, 14, [90, 14], [87, 6]),
      p('WR', 'H', 71.5, 31, [82, 31], [85, 11]),
      p('TE', 'Y', 72.0, 66, [84, 66], [89, 88]),
      p('WR', 'Z', 72.5, 86, [92, 86], [89, 94]),
    ],
    defense: defCover2(74),
    branches: [
      {
        labelEn: '12-Yd Sideline Out',
        labelZh: '12 码边线快切停表',
        playerIndex: 8,
        route: [[71.5, 31], [84, 31], [87, 9]],
        ballTarget: [87, 9],
        ballAction: 'pass',
        noteEn: 'Break flat toward the boundary and step cleanly out of bounds.',
        noteZh: '平切至边线接球后顺势迈出界外停表。',
      },
      {
        labelEn: 'Deep Comeback',
        labelZh: '深区边线回折',
        playerIndex: 10,
        route: [[72.5, 86], [93, 86], [89, 94]],
        ballTarget: [89, 94],
        ballAction: 'pass',
        noteEn: 'Push the bail corner deep and snap back to the sideline marker.',
        noteZh: '逼退角卫后急停回折至边线首攻标杆。',
      },
      {
        labelEn: 'TE Corner Out',
        labelZh: '近端锋外角停表',
        playerIndex: 9,
        route: [[72.0, 66], [85, 66], [92, 91]],
        ballTarget: [92, 91],
        ballAction: 'pass',
        noteEn: 'Attack the sideline window behind a soft flat defender.',
        noteZh: '越过平区防守直击右侧边线停表窗口。',
      },
      {
        labelEn: 'Quick Check Sideline',
        labelZh: '跑卫快速出界短点',
        playerIndex: 6,
        route: [[66, 56], [71, 72], [79, 92]],
        ballTarget: [79, 92],
        ballAction: 'pass',
        noteEn: 'Secure a quick 6-yard gain and get out of bounds immediately.',
        noteZh: '稳拿 6 码并迅速跑出边线节省暂停。',
      },
    ],
  },

  // =========================================================================
  // DEFENSE (8 CURATED NFL CONCEPTS)
  // =========================================================================
  {
    id: 'double-a-gap-blitz',
    nameEn: 'Double A-Gap Blitz',
    nameZh: '双 A 区中路突袭',
    formationEn: 'Nickel Double-A Mug (Cover 1)',
    formationZh: '五分卫双线卫顶格突袭（单深区人盯人）',
    side: 'defense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'LB',
    summaryEn: 'Twin linebackers mug both A-gaps to stress slide protection, collapsing the pocket interior.',
    summaryZh: '两名线卫贴脸压迫两侧 A 区撕裂保护配合，直扑四分卫正面口袋。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [47.5, 50], [46, 52]),
      p('RB', 'RB', 51, 44, [55.5, 47], [56, 48]),
      p('WR', 'X', 57.5, 14, [72, 14], [83, 24]),
      p('WR', 'H', 56.5, 29, [66, 30], [74, 38]),
      p('TE', 'Y', 57.0, 65, [65, 65], [73, 73]),
      p('WR', 'Z', 57.5, 86, [74, 86], [89, 86]),
    ],
    defense: [
      p('EDGE', 'LE', 61, 38, [55, 41], [50, 46]),
      p('DT', '3T', 60.8, 43.5, [57.5, 43]),
      p('DT', '3T', 60.8, 56.5, [57.5, 57]),
      p('EDGE', 'RE', 61, 62, [55, 59], [50, 54]),
      p('LB', 'MIKE', 61.2, 47.6, [56, 48.2], [49, 49.5]),
      p('LB', 'WILL', 61.2, 52.4, [56, 51.8], [49, 50.5]),
      p('CB', 'LCB', 62.5, 14, [72, 15], [82, 24]),
      p('CB', 'NB', 63.0, 29, [67, 31], [74, 38]),
      p('CB', 'RCB', 62.5, 86, [74, 86], [88, 86]),
      p('S', 'SS', 67.5, 65, [69, 66], [74, 72]),
      p('S', 'FS', 77.0, 50, [83, 49], [87, 48]),
    ],
    branches: [
      {
        labelEn: 'Full Double-A Pressure',
        labelZh: '双 A 区全力施压',
        playerIndex: 4,
        route: [[61.2, 47.6], [56, 48.2], [48.5, 49.5]],
        ballTarget: [48.5, 49.5],
        ballAction: 'none',
        noteEn: 'Both mugged linebackers shoot cleanly past the center.',
        noteZh: '双线卫同步穿透中路缺口直逼四分卫。',
      },
      {
        labelEn: 'Sim Pressure Drop',
        labelZh: '伪突袭回撤中路',
        playerIndex: 4,
        route: [[61.2, 47.6], [59.5, 48], [67, 44], [73, 40]],
        ballTarget: [74, 38],
        ballAction: 'pass',
        noteEn: 'Bail into the throwing lane to rob the hot slant.',
        noteZh: '假突袭后瞬间回撤断截快速热路线斜传。',
      },
      {
        labelEn: 'Cross-Dog Stunt',
        labelZh: '双线卫交叉错位突袭',
        playerIndex: 4,
        route: [[61.2, 47.6], [59, 52.5], [50, 52]],
        ballTarget: [49, 50.5],
        ballAction: 'none',
        noteEn: 'Cross behind the DT to defeat the running back chip block.',
        noteZh: '交叉换位避开跑卫正面协防封堵。',
      },
      {
        labelEn: 'Peel RB Out',
        labelZh: '剥离跟防外拉跑卫',
        playerIndex: 4,
        route: [[61.2, 47.6], [59, 44], [64, 34]],
        ballTarget: [64, 34],
        ballAction: 'pass',
        noteEn: 'Peel off the blitz immediately if the back flares to the flat.',
        noteZh: '发现跑卫外拉接球时立刻撤离突袭贴身跟防。',
      },
    ],
  },
  {
    id: 'nickel-press-switch',
    nameEn: 'Nickel Press Switch',
    nameZh: '五分卫贴身换防',
    formationEn: 'Nickel 4-2-5 Press Man (Banjo)',
    formationZh: '五分卫 4-2-5 贴身换防人盯人',
    side: 'defense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'CB',
    summaryEn: 'Outside CB and nickel pass off stacked rub routes cleanly with in-out banjo rules.',
    summaryZh: '外侧角卫与槽位角卫默契执行内外换防法则，完美化解掩护交叉路线。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [48.5, 50], [49.5, 51]),
      p('RB', 'RB', 51, 44, [55, 42], [61, 35]),
      p('WR', 'X', 57.5, 14, [73, 14], [89, 14]),
      p('TE', 'Y', 57.0, 64, [69, 64], [80, 56]),
      p('WR', 'H', 55.5, 78, [64, 83], [75, 89]),
      p('WR', 'Z', 57.5, 84, [66, 76], [78, 70]),
    ],
    defense: [
      p('EDGE', 'LE', 61, 39, [56, 41.5]),
      p('DT', '3T', 60.8, 46, [57, 46.5]),
      p('DT', '1T', 60.8, 53.5, [57, 53]),
      p('EDGE', 'RE', 61, 61, [56, 58.5]),
      p('LB', 'WILL', 66, 44, [65, 39]),
      p('LB', 'MIKE', 66, 58, [70, 59]),
      p('CB', 'LCB', 62, 14, [74, 14], [89, 14]),
      p('CB', 'NB', 63, 76, [68, 76], [78, 71]),
      p('CB', 'RCB', 62, 85, [67, 85], [76, 89]),
      p('S', 'SS', 73, 66, [77, 58]),
      p('S', 'FS', 77, 46, [85, 40]),
    ],
    branches: [
      {
        labelEn: 'Banjo Out-In Switch',
        labelZh: '内外换防交接',
        playerIndex: 8,
        route: [[62, 85], [66, 85], [76, 89]],
        ballTarget: [75, 89],
        ballAction: 'pass',
        noteEn: 'Outside CB takes the first out-breaker while nickel rides the crosser.',
        noteZh: '外角卫接管外切路线，槽角卫顺接内切路线。',
      },
      {
        labelEn: 'Lock & Trail Man',
        labelZh: '死锁尾随人盯人',
        playerIndex: 8,
        route: [[62, 85], [66, 78], [78, 71]],
        ballTarget: [78, 70],
        ballAction: 'pass',
        noteEn: 'Fight over the pick to stay hip-to-hip on the #1 receiver.',
        noteZh: '挤过掩护紧贴头号接球手髋部跟防。',
      },
      {
        labelEn: 'Trap Jump Flat',
        labelZh: '边线陷阱抢断',
        playerIndex: 8,
        route: [[62, 85], [64, 83], [70, 87]],
        ballTarget: [70, 87],
        ballAction: 'pass',
        noteEn: 'Jump the out route aggressively with safety help over top.',
        noteZh: '背靠安全卫保护，果断前扑抢断外切球。',
      },
      {
        labelEn: 'Zone Bail Deep',
        labelZh: '假贴身转深区退守',
        playerIndex: 8,
        route: [[62, 85], [74, 87], [88, 88]],
        ballTarget: [80, 56],
        ballAction: 'pass',
        noteEn: 'Disguise press at snap then bail into deep third.',
        noteZh: '开球前佯装贴防，瞬间后撤守住外侧深区。',
      },
    ],
  },
  {
    id: 'tampa2-seam-robber',
    nameEn: 'Tampa 2 Seam Robber',
    nameZh: '坦帕 2 接缝抄截体系',
    formationEn: '4-3 Tampa 2 Shell',
    formationZh: '4-3 坦帕二深区阵型',
    side: 'defense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'LB',
    summaryEn: 'The athletic Mike linebacker runs deep down the middle pole to take away the signature Cover 2 seam.',
    summaryZh: '运动型中线卫高速回撤封锁中路纵深走廊，堵死传统二深区的接缝漏洞。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [48, 50], [49, 50]),
      p('RB', 'RB', 51, 44, [57, 45], [65, 48]),
      p('WR', 'X', 57.5, 14, [75, 14], [95, 15]),
      p('WR', 'H', 56.5, 32, [74, 34], [92, 43]),
      p('TE', 'Y', 57.0, 65, [74, 62], [94, 52]),
      p('WR', 'Z', 57.5, 86, [75, 86], [95, 85]),
    ],
    defense: [
      p('EDGE', 'LE', 61, 39.5, [56, 42]),
      p('DT', '3T', 60.8, 46.5, [56.8, 47]),
      p('DT', '1T', 60.8, 53.5, [57, 53]),
      p('EDGE', 'RE', 61, 60.5, [56, 58]),
      p('LB', 'WILL', 66.2, 41, [73, 38], [76, 37]),
      p('LB', 'MIKE', 66.2, 50, [79, 50], [92, 50]),
      p('LB', 'SAM', 66.2, 60, [73, 63], [76, 65]),
      p('CB', 'LCB', 63.5, 15, [68, 17], [71, 20]),
      p('CB', 'RCB', 63.5, 85, [68, 83], [71, 80]),
      p('S', 'FS', 77.0, 31, [88, 25], [96, 23]),
      p('S', 'SS', 77.0, 69, [88, 75], [96, 77]),
    ],
    branches: [
      {
        labelEn: 'Deep Pole Carry',
        labelZh: '中路纵深长途追防',
        playerIndex: 5,
        route: [[66.2, 50], [80, 50], [93, 51]],
        ballTarget: [94, 52],
        ballAction: 'pass',
        noteEn: 'Sprint deep through the middle hash to undercut the TE seam.',
        noteZh: '沿中轴全力回撤，在近端锋身前断截接缝传球。',
      },
      {
        labelEn: 'Rob Left Bender',
        labelZh: '左侧斜插抢断',
        playerIndex: 5,
        route: [[66.2, 50], [77, 46], [90, 43]],
        ballTarget: [92, 43],
        ballAction: 'pass',
        noteEn: 'Read QB eyes and break sharply onto the slot bender.',
        noteZh: '锁定四分卫视线果断扑向左侧槽位内折路线。',
      },
      {
        labelEn: 'Wall Mid-Hook',
        labelZh: '中短区筑墙拦截',
        playerIndex: 5,
        route: [[66.2, 50], [70, 49], [66, 48]],
        ballTarget: [65, 48],
        ballAction: 'pass',
        noteEn: 'Rally down quickly to stop the RB checkdown short of the sticks.',
        noteZh: '在首攻线前迅速下压封锁跑卫短传。',
      },
      {
        labelEn: 'Delayed Green-Dog',
        labelZh: '延迟中路突袭',
        playerIndex: 5,
        route: [[66.2, 50], [63, 50], [52, 50]],
        ballTarget: [49, 50],
        ballAction: 'none',
        noteEn: 'Trigger forward as a delayed blitzer if the RB stays in to block.',
        noteZh: '发现跑卫留守保护时果断发动延迟突袭。',
      },
    ],
  },
  {
    id: 'cover3-buzz-sky',
    nameEn: 'Cover 3 Buzz Sky',
    nameZh: '三深区安全卫下沉联动',
    formationEn: '4-3 Over Cover 3 Buzz',
    formationZh: '4-3 强侧三深区安全卫下压',
    side: 'defense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'S',
    summaryEn: 'Late post-snap safety rotation drops the strong safety into the hook/curl while the FS rotates center-field.',
    summaryZh: '开球后安全卫晚动轮转：强侧安全卫下沉钩区，自由安全卫疾驰镇守深中区。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [48.5, 50], [49.5, 51]),
      p('RB', 'RB', 51, 44, [56, 36], [64, 24]),
      p('WR', 'X', 57.5, 14, [75, 14], [94, 16]),
      p('TE', 'Y', 57.0, 65, [72, 65], [81, 52]),
      p('WR', 'H', 56.5, 76, [66, 77], [76, 86]),
      p('WR', 'Z', 57.5, 87, [76, 87], [96, 84]),
    ],
    defense: [
      p('EDGE', 'LE', 61, 39, [56, 41.5]),
      p('DT', '3T', 60.8, 46, [57, 46.5]),
      p('DT', '1T', 60.8, 54, [57, 53.5]),
      p('EDGE', 'RE', 61, 62, [56, 59]),
      p('LB', 'WILL', 66.5, 42, [67, 30], [66, 25]),
      p('LB', 'MIKE', 66.5, 52, [74, 48]),
      p('LB', 'SAM', 66.5, 65, [68, 76], [73, 84]),
      p('CB', 'LCB', 65, 15, [79, 15], [93, 17]),
      p('CB', 'RCB', 65, 86, [79, 85], [94, 83]),
      p('S', 'FS', 75, 36, [83, 46], [91, 50]),
      p('S', 'SS', 75, 65, [72, 60], [79, 53]),
    ],
    branches: [
      {
        labelEn: 'Buzz Hook Robber',
        labelZh: '下沉钩区截击',
        playerIndex: 10,
        route: [[75, 65], [71, 60], [80, 53]],
        ballTarget: [81, 52],
        ballAction: 'pass',
        noteEn: 'Drop down into the intermediate hook to undercut the TE crosser.',
        noteZh: '迅速下沉至中短钩区截击近端锋内切路线。',
      },
      {
        labelEn: 'Sky Force Flat',
        labelZh: '强力外压平区',
        playerIndex: 10,
        route: [[75, 65], [70, 74], [75, 85]],
        ballTarget: [76, 86],
        ballAction: 'pass',
        noteEn: 'Drive downhill outside to force the flat out-route back inside.',
        noteZh: '沿外侧下压平区，封死接球手边线外切。',
      },
      {
        labelEn: 'Stay Two-High Disguise',
        labelZh: '假轮转保持双深区',
        playerIndex: 10,
        route: [[75, 65], [84, 70], [93, 74]],
        ballTarget: [96, 84],
        ballAction: 'pass',
        noteEn: 'Hold the two-high shell to cap the outside vertical.',
        noteZh: '佯装下压后突然退回深区封顶纵深路线。',
      },
      {
        labelEn: 'Edge Safety Blitz',
        labelZh: '安全卫侧翼突袭',
        playerIndex: 10,
        route: [[75, 65], [64, 67], [51, 53]],
        ballTarget: [49.5, 51],
        ballAction: 'none',
        noteEn: 'Time the snap and scream off the strong edge untouched.',
        noteZh: '踩准开球节奏从强侧边缘高速突袭四分卫。',
      },
    ],
  },
  {
    id: 'edge-contain-twist',
    nameEn: 'Edge Contain Twist',
    nameZh: '边锋钳制交叉冲传',
    formationEn: 'Nickel T-E Stunt (4-Man Rush)',
    formationZh: '五分卫锋线 T-E 交叉冲传',
    side: 'defense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'EDGE',
    summaryEn: 'The 3-technique DT crashes the tackle hip while the EDGE loops tightly inside for a clean path to the QB.',
    summaryZh: '内锋强行撞击截锋外肩，边锋紧贴其身后绕切内侧直插四分卫怀中。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [48, 50], [49, 51]),
      p('RB', 'RB', 51, 44, [55.5, 45], [56, 44]),
      p('WR', 'X', 57.5, 14, [73, 14], [85, 22]),
      p('WR', 'H', 56.5, 29, [69, 30], [82, 34]),
      p('TE', 'Y', 57.0, 65, [68, 66], [79, 70]),
      p('WR', 'Z', 57.5, 86, [75, 86], [91, 86]),
    ],
    defense: [
      p('EDGE', 'LE', 61, 38.5, [57.5, 39.5], [54, 42]),
      p('DT', '1T', 60.8, 47.5, [57.5, 48]),
      p('DT', '3T', 60.8, 55.0, [57.5, 59.5], [53, 62]),
      p('EDGE', 'RE', 61.2, 62.5, [59.5, 60.5], [56, 54.5], [49.5, 51.5]),
      p('LB', 'WILL', 66.5, 43, [71, 41]),
      p('LB', 'MIKE', 66.5, 57, [72, 60]),
      p('CB', 'LCB', 65, 14, [76, 15], [86, 22]),
      p('CB', 'NB', 64.5, 29, [72, 31], [82, 34]),
      p('CB', 'RCB', 65, 86, [77, 86], [90, 86]),
      p('S', 'FS', 77, 36, [85, 34]),
      p('S', 'SS', 77, 65, [84, 67]),
    ],
    branches: [
      {
        labelEn: 'Inside T-E Looper',
        labelZh: 'T-E 内绕交叉冲传',
        playerIndex: 3,
        route: [[61.2, 62.5], [59.5, 60.5], [56, 54.5], [49.2, 51.2]],
        ballTarget: [49, 51],
        ballAction: 'none',
        noteEn: 'Wrap tight off the penetrating 3-technique into the B-gap.',
        noteZh: '紧贴穿透内锋身后顺势绕切 B 区擒杀四分卫。',
      },
      {
        labelEn: 'Wide Edge Contain',
        labelZh: '外沿绝对封锁',
        playerIndex: 3,
        route: [[61.2, 62.5], [56, 65], [49.5, 62]],
        ballTarget: [49, 56],
        ballAction: 'none',
        noteEn: 'Hold outside shoulder leverage to trap a scrambling QB in the pocket.',
        noteZh: '死守外侧身位，堵死机动型四分卫逃逸通道。',
      },
      {
        labelEn: 'Speed-to-Power Bull',
        labelZh: '速度转力量强推',
        playerIndex: 3,
        route: [[61.2, 62.5], [56, 60], [50, 54]],
        ballTarget: [49, 51],
        ballAction: 'none',
        noteEn: 'Drive straight through the RT chest to collapse the pocket depth.',
        noteZh: '直接硬推右截锋压塌四分卫后撤空间。',
      },
      {
        labelEn: 'Zone Drop Flat',
        labelZh: '边锋突然回撤平区',
        playerIndex: 3,
        route: [[61.2, 62.5], [64, 68], [72, 71]],
        ballTarget: [79, 70],
        ballAction: 'pass',
        noteEn: 'Drop out into the quick-pass window to surprise the QB.',
        noteZh: '意外回撤平区截断快传线路。',
      },
    ],
  },
  {
    id: 'goal-line-bear-front',
    nameEn: 'Goal-Line Bear Front',
    nameZh: '门线巨熊五锋防线',
    formationEn: 'Goal-Line 5-3 Bear (Man-Zero)',
    formationZh: '门线 5-3 巨熊阵型（全贴防）',
    side: 'defense',
    losX: 126,
    firstDownX: 146,
    focusRole: 'DT',
    summaryEn: 'Covers the center and both guards head-up with five down linemen to deny short-yardage interior push.',
    summaryZh: '五名重型锋线全面覆盖中锋与双护锋，彻底锁死门线强行冲球通道。',
    offense: [
      p('OT', 'LT', 124.2, 40.5, [127.5, 41.5]),
      p('G', 'LG', 124.6, 45.2, [127.5, 45.5]),
      p('C', 'C', 125.0, 50.0, [127.8, 50.0]),
      p('G', 'RG', 124.6, 54.8, [127.5, 54.5]),
      p('OT', 'RT', 124.2, 59.5, [127.5, 58.5]),
      p('QB', 'QB', 122.2, 50, [120.5, 51]),
      p('FB', 'FB', 118.5, 50, [123, 52.5], [129, 53]),
      p('RB', 'RB', 114.5, 50, [120, 52], [129, 53.5], [136, 53]),
      p('TE', 'Y', 124.2, 35.5, [128, 36]),
      p('TE', 'U', 124.2, 64.5, [128, 64]),
      p('WR', 'X', 124.5, 16, [132, 16], [142, 20]),
    ],
    defense: [
      p('EDGE', 'LE', 127.5, 34.5, [125.5, 37]),
      p('DT', '3T', 127.2, 44.5, [125.5, 45.5]),
      p('DT', 'NT', 127.0, 50.0, [125.2, 50.2]),
      p('DT', '3T', 127.2, 55.5, [125.5, 54.5]),
      p('EDGE', 'RE', 127.5, 65.5, [125.5, 63]),
      p('LB', 'WILL', 130.5, 41, [128, 45]),
      p('LB', 'MIKE', 130.5, 50, [127.8, 52.5]),
      p('LB', 'SAM', 130.5, 60, [128.5, 61]),
      p('CB', 'LCB', 128.5, 16, [134, 17], [142, 20]),
      p('CB', 'RCB', 129.5, 76, [132, 70]),
      p('S', 'SS', 135.0, 50, [131, 51]),
    ],
    branches: [
      {
        labelEn: 'Anchor Two-Gap Wall',
        labelZh: '双区扎根筑墙',
        playerIndex: 2,
        route: [[127.0, 50.0], [125.5, 50.5], [125.2, 52.0]],
        ballTarget: [128, 53],
        ballAction: 'handoff',
        noteEn: 'Stand up the center and shed cleanly into the ball carrier.',
        noteZh: '顶住中锋重心并顺势甩脱擒抱持球跑卫。',
      },
      {
        labelEn: 'A-Gap Submarine Spike',
        labelZh: '低重心钻击 A 区',
        playerIndex: 2,
        route: [[127.0, 50.0], [124.2, 52.0], [122.0, 52.5]],
        ballTarget: [123, 52.5],
        ballAction: 'handoff',
        noteEn: 'Shoot low underneath the snap to blow up the mesh point.',
        noteZh: '低身钻入中护锋缝隙直接破坏交球点。',
      },
      {
        labelEn: 'Slant Strong C-Gap',
        labelZh: '强侧斜切压缩',
        playerIndex: 2,
        route: [[127.0, 50.0], [125.5, 54.5], [124.5, 56.5]],
        ballTarget: [129, 55],
        ballAction: 'handoff',
        noteEn: 'Slant with the front to spill the lead blocker toward the sideline.',
        noteZh: '随防线整体斜移，把跑卫逼向边线包围圈。',
      },
      {
        labelEn: 'Hands Up Pass Lane',
        labelZh: '识破假跑举手封传',
        playerIndex: 2,
        route: [[127.0, 50.0], [125.8, 49.5], [126.5, 48.5]],
        ballTarget: [142, 20],
        ballAction: 'pass',
        noteEn: 'Read high-hat pass set and get hands into the quick throwing lane.',
        noteZh: '识破门线假跑真传，迅速举手干扰快传视野。',
      },
    ],
  },
  {
    id: 'quarter-quarter-half',
    nameEn: 'Quarter-Quarter-Half',
    nameZh: 'Cover 6 半场混合区域',
    formationEn: 'Nickel Cover 6 Split-Field',
    formationZh: '五分卫 Cover 6 左右分治防守',
    side: 'defense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'S',
    summaryEn: 'Plays Quarters (Cover 4) to the passing strength and Cover 2 to the boundary, combining deep protection with edge support.',
    summaryZh: '强侧采用四深区紧跟纵深，弱侧切换二深区压迫边线，攻防平衡极佳。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [48.5, 50], [49.5, 51]),
      p('RB', 'RB', 51, 44, [55, 36], [63, 22]),
      p('WR', 'X', 57.5, 14, [74, 14], [91, 15]),
      p('TE', 'Y', 57.0, 65, [73, 64], [91, 61]),
      p('WR', 'H', 56.5, 76, [67, 78], [76, 87]),
      p('WR', 'Z', 57.5, 88, [76, 88], [97, 86]),
    ],
    defense: [
      p('EDGE', 'LE', 61, 39, [56, 41.5]),
      p('DT', '3T', 60.8, 46, [57, 46.5]),
      p('DT', '1T', 60.8, 53.5, [57, 53]),
      p('EDGE', 'RE', 61, 61, [56, 58.5]),
      p('LB', 'WILL', 66.5, 43, [72, 39]),
      p('LB', 'MIKE', 66.5, 56, [74, 55]),
      p('CB', 'LCB', 63.5, 15, [67, 17], [68, 21]),
      p('CB', 'NB', 64.5, 75, [71, 79], [76, 86]),
      p('CB', 'RCB', 66.5, 88, [82, 87], [96, 86]),
      p('S', 'FS', 76.5, 31, [87, 25], [95, 22]),
      p('S', 'SS', 75.5, 67, [84, 64], [93, 61]),
    ],
    branches: [
      {
        labelEn: 'Quarters Match Seam',
        labelZh: '四深区锁防接缝',
        playerIndex: 10,
        route: [[75.5, 67], [84, 64], [93, 61]],
        ballTarget: [91, 61],
        ballAction: 'pass',
        noteEn: 'Match #2 vertical cleanly on the Quarters side.',
        noteZh: '在强侧四深区紧贴二号接球手纵深路线。',
      },
      {
        labelEn: 'Poach Crosser Help',
        labelZh: '弱侧安全卫协防横切',
        playerIndex: 9,
        route: [[76.5, 31], [82, 42], [86, 52]],
        ballTarget: [86, 52],
        ballAction: 'pass',
        noteEn: 'Drive over the middle to cap an inside crosser.',
        noteZh: '迅速内移协防中路深区横切。',
      },
      {
        labelEn: 'Cover 2 Trap Flat',
        labelZh: '弱侧角卫平区伏击',
        playerIndex: 6,
        route: [[63.5, 15], [65, 20], [64, 23]],
        ballTarget: [63, 22],
        ballAction: 'pass',
        noteEn: 'Squat on the boundary RB flat under half-field safety protection.',
        noteZh: '在弱侧安全卫保护下前压封杀跑卫平区。',
      },
      {
        labelEn: 'Bracket #1 Corner',
        labelZh: '双人夹击外侧深区',
        playerIndex: 10,
        route: [[75.5, 67], [85, 76], [95, 83]],
        ballTarget: [97, 86],
        ballAction: 'pass',
        noteEn: 'Widen over the top when #2 runs into the flat.',
        noteZh: '二号接球手转入平区后迅速外扩包夹头号接球手。',
      },
    ],
  },
  {
    id: 'spy-scramble',
    nameEn: 'Spy Scramble',
    nameZh: '机动四分卫盯防笼锁',
    formationEn: 'Nickel QB Spy Contain (Cover 1)',
    formationZh: '五分卫四分卫专人盯防阵型',
    side: 'defense',
    losX: 59,
    firstDownX: 71,
    focusRole: 'LB',
    summaryEn: 'Disciplined mush-rush lanes keep the QB boxed in while an athletic LB mirrors every lateral scramble step.',
    summaryZh: '冲传锋线严守走廊围堵，高机动中线卫全程镜像盯防阻止四分卫逃逸冲球。',
    offense: [
      ...olPassPro(59),
      p('QB', 'QB', 51, 50, [47, 50], [51, 61], [62, 68]),
      p('RB', 'RB', 51, 44, [55, 42], [58, 41]),
      p('WR', 'X', 57.5, 14, [76, 14], [94, 20]),
      p('WR', 'H', 56.5, 29, [71, 30], [84, 42]),
      p('TE', 'Y', 57.0, 65, [72, 65], [84, 77]),
      p('WR', 'Z', 57.5, 86, [77, 86], [94, 82]),
    ],
    defense: [
      p('EDGE', 'LE', 61, 38.5, [55, 39], [52, 41]),
      p('DT', '3T', 60.8, 46.5, [56, 47]),
      p('DT', '1T', 60.8, 53.5, [56, 53]),
      p('EDGE', 'RE', 61, 61.5, [55, 62], [52, 61]),
      p('LB', 'MIKE', 65.5, 50, [64.5, 56], [62, 64], [61.5, 67]),
      p('LB', 'WILL', 66.5, 65, [73, 66], [83, 76]),
      p('CB', 'LCB', 63, 14, [76, 15], [93, 20]),
      p('CB', 'NB', 63.5, 29, [72, 31], [83, 42]),
      p('CB', 'RCB', 63, 86, [77, 86], [93, 82]),
      p('S', 'FS', 77, 46, [85, 46]),
      p('S', 'SS', 76, 62, [84, 66]),
    ],
    branches: [
      {
        labelEn: 'Mirror & Trigger Spy',
        labelZh: '镜像跟随与果断出击',
        playerIndex: 4,
        route: [[65.5, 50], [64.5, 57], [62, 65], [61, 68]],
        ballTarget: [62, 68],
        ballAction: 'run',
        noteEn: 'Stay square on the QB hip and close the moment he crosses the pocket.',
        noteZh: '正面对齐四分卫步伐，越线瞬间果断封杀。',
      },
      {
        labelEn: 'Delayed Spy Blitz',
        labelZh: '抓空当延迟突袭',
        playerIndex: 4,
        route: [[65.5, 50], [60, 50], [51, 51]],
        ballTarget: [49, 50],
        ballAction: 'none',
        noteEn: 'Attack up the middle once the QB drops his eyes.',
        noteZh: '四分卫低头寻隙瞬间直冲中路迫使其仓促出手。',
      },
      {
        labelEn: 'Cut Scramble Lane',
        labelZh: '提前卡死边线逃逸',
        playerIndex: 4,
        route: [[65.5, 50], [64, 62], [65, 73]],
        ballTarget: [66, 74],
        ballAction: 'run',
        noteEn: 'Beat the QB to the perimeter hash to force a throwaway.',
        noteZh: '抢先卡住外侧角度逼迫四分卫扔出界外球。',
      },
      {
        labelEn: 'Drop Rob Throwing Lane',
        labelZh: '后撤封堵中路传球线',
        playerIndex: 4,
        route: [[65.5, 50], [72, 48], [80, 44]],
        ballTarget: [84, 42],
        ballAction: 'pass',
        noteEn: 'Sink under the deep crosser when the QB stays in the pocket.',
        noteZh: '四分卫留在口袋内时顺势后撤拦截中路斜插。',
      },
    ],
  },

  // =========================================================================
  // SPECIAL TEAMS (4 CURATED NFL CONCEPTS)
  // =========================================================================
  {
    id: 'directional-punt-gunner',
    nameEn: 'Directional Punt Gunner',
    nameZh: '边线定向弃踢追击',
    formationEn: 'Shield Punt Spread (Special Teams)',
    formationZh: '护盾弃踢散开阵型（特勤组）',
    side: 'special',
    losX: 46,
    focusRole: 'P',
    summaryEn: 'High-hangtime directional kick pins the returner inside the 10 while split gunners sprint down the numbers.',
    summaryZh: '高滞空定向弃踢将球精准落入端区前 10 码，两侧追击手沿数字线高速合围。',
    offense: [
      p('OT', 'LT', 44.5, 42, [49, 41], [66, 36]),
      p('G', 'LG', 44.8, 46, [48, 46], [67, 45]),
      p('LS', 'LS', 45.2, 50, [48, 50], [70, 50]),
      p('G', 'RG', 44.8, 54, [48, 54], [67, 56]),
      p('OT', 'RT', 44.5, 58, [49, 59], [66, 65]),
      p('FB', 'PP', 39.5, 46, [44, 45], [64, 42]),
      p('TE', 'W1', 39.5, 50, [44, 51], [66, 52]),
      p('LB', 'W2', 39.5, 54, [44, 56], [64, 62]),
      p('WR', 'GUN', 44.8, 13, [76, 12], [114, 16]),
      p('WR', 'GUN', 44.8, 87, [76, 86], [114, 78]),
      p('P', 'P', 29.0, 50, [31.5, 50], [34, 50]),
    ],
    defense: [
      p('EDGE', 'R1', 47.5, 41, [42, 43]),
      p('DT', 'R2', 47.5, 46, [43, 47]),
      p('DT', 'R3', 47.5, 54, [43, 53]),
      p('EDGE', 'R4', 47.5, 59, [42, 57]),
      p('LB', 'HL1', 49.5, 36, [64, 34]),
      p('LB', 'HL2', 49.5, 64, [64, 64]),
      p('CB', 'JM1', 48.0, 12, [64, 13], [84, 15]),
      p('CB', 'JM2', 48.5, 17, [66, 16], [86, 19]),
      p('CB', 'JM3', 48.0, 88, [64, 86], [84, 82]),
      p('S', 'JM4', 48.5, 83, [66, 82], [86, 77]),
      p('PR', 'PR', 112.0, 50, [118, 22], [122, 16]),
    ],
    branches: [
      {
        labelEn: 'Coffin Corner Left',
        labelZh: '左角棺材角精准落点',
        playerIndex: 10,
        route: [[29.0, 50], [32.5, 49], [35, 48]],
        ballTarget: [128, 13],
        ballAction: 'punt',
        noteEn: 'Pin the punt outside the left numbers inside the 10-yard line.',
        noteZh: '定向踢向左侧边线 10 码内压缩回攻空间。',
      },
      {
        labelEn: 'High Hangtime Sky',
        labelZh: '超高滞空迫使公平接球',
        playerIndex: 10,
        route: [[29.0, 50], [31.5, 50], [33, 50]],
        ballTarget: [116, 22],
        ballAction: 'punt',
        noteEn: 'Maximize 4.8s hangtime so gunners arrive at the catch point.',
        noteZh: '拉高滞空时间让追击手在接球瞬间到达。',
      },
      {
        labelEn: 'Right Boundary Aussie',
        labelZh: '右侧澳式低弹弃踢',
        playerIndex: 10,
        route: [[29.0, 50], [32.5, 51], [35, 52]],
        ballTarget: [126, 84],
        ballAction: 'punt',
        noteEn: 'Backspin drop-punt away from the returner’s strong side.',
        noteZh: '澳式旋转落球避开回攻手惯用侧。',
      },
      {
        labelEn: 'Fake Punt Direct Snap',
        labelZh: '假弃踢直传护盾冲球',
        playerIndex: 5,
        route: [[39.5, 46], [46, 40], [58, 35]],
        ballTarget: [58, 35],
        ballAction: 'run',
        noteEn: 'Direct snap to the personal protector vs overloaded rush.',
        noteZh: '面对重兵冲踢时直接开球给护盾手突击拿首攻。',
      },
    ],
  },
  {
    id: 'kickoff-wedge-return',
    nameEn: 'Kickoff Wedge Return',
    nameZh: '开球楔形墙回攻',
    formationEn: 'Dynamic Kickoff Return (Special Teams)',
    formationZh: '动态开球楔形回攻阵型（特勤组）',
    side: 'special',
    losX: 96,
    focusRole: 'KR',
    summaryEn: 'Frontline return blockers seal the seam while the kick returner hits the wedge crease at full speed.',
    summaryZh: '前排回攻护墙切开中路缝隙，开球回攻手满速穿透楔形走廊反击。',
    offense: [
      p('KR', 'KR', 22, 50, [38, 50], [56, 44], [78, 34]),
      p('RB', 'KR2', 28, 62, [44, 56], [62, 52]),
      p('FB', 'WD1', 50, 44, [62, 42], [74, 38]),
      p('TE', 'WD2', 50, 56, [62, 52], [74, 48]),
      p('LB', 'B1', 78, 16, [74, 24], [69, 28]),
      p('S', 'B2', 78, 28, [74, 32], [70, 35]),
      p('TE', 'B3', 78, 40, [74, 42], [71, 43]),
      p('FB', 'B4', 78, 50, [74, 50], [72, 51]),
      p('LB', 'B5', 78, 62, [74, 60], [72, 58]),
      p('WR', 'B6', 78, 74, [74, 70], [70, 66]),
      p('CB', 'B7', 78, 86, [74, 78], [69, 73]),
    ],
    defense: [
      p('CB', 'L1', 90, 12, [70, 18], [56, 26]),
      p('S', 'L2', 90, 22, [72, 26], [58, 32]),
      p('LB', 'L3', 90, 32, [74, 35], [60, 39]),
      p('LB', 'L4', 90, 42, [75, 43], [62, 45]),
      p('S', 'L5', 90, 50, [76, 50], [64, 49]),
      p('LB', 'R5', 90, 58, [75, 57], [63, 55]),
      p('LB', 'R4', 90, 68, [74, 65], [61, 61]),
      p('S', 'R3', 90, 78, [72, 74], [58, 69]),
      p('CB', 'R2', 90, 88, [70, 82], [56, 75]),
      p('WR', 'R1', 96, 36, [78, 39], [64, 42]),
      p('K', 'K', 112, 50, [96, 50], [82, 50]),
    ],
    branches: [
      {
        labelEn: 'Middle Wedge Crease',
        labelZh: '中路楔形通道直插',
        playerIndex: 0,
        route: [[22, 50], [38, 50], [58, 44], [80, 35]],
        ballTarget: [22, 50],
        ballAction: 'kick',
        noteEn: 'Follow the double-team wedge straight up the left-middle seam.',
        noteZh: '紧跟双人楔形护墙沿左中通道高速直插。',
      },
      {
        labelEn: 'Bounce Left Wall',
        labelZh: '借墙外绕左边线',
        playerIndex: 0,
        route: [[22, 50], [36, 40], [56, 22], [82, 14]],
        ballTarget: [22, 50],
        ballAction: 'kick',
        noteEn: 'Hit the perimeter wall once outside contain gets pinned inside.',
        noteZh: '外沿封堵被锁入内侧后瞬间加速切向左边线。',
      },
      {
        labelEn: 'Reverse Cross-Field',
        labelZh: '跨场反向递球突袭',
        playerIndex: 1,
        route: [[28, 62], [38, 54], [56, 74], [82, 84]],
        ballTarget: [28, 62],
        ballAction: 'handoff',
        noteEn: 'Hand off across the grain against over-pursuing coverage.',
        noteZh: '利用对手全员偏向左侧发动跨场反跑奇袭。',
      },
      {
        labelEn: 'Secured Touchback',
        labelZh: '稳健接球保护球权',
        playerIndex: 0,
        route: [[22, 50], [34, 50], [48, 50]],
        ballTarget: [22, 50],
        ballAction: 'kick',
        noteEn: 'Protect ball security north-south through traffic.',
        noteZh: '两手紧抱橄榄球稳步中路推进避免掉球。',
      },
    ],
  },
  {
    id: 'field-goal-protect',
    nameEn: 'Field Goal Protect',
    nameZh: '任意球射门保护',
    formationEn: 'Heavy Wing FG Unit (Special Teams)',
    formationZh: '双翼重保护任意球阵型（特勤组）',
    side: 'special',
    losX: 108,
    focusRole: 'K',
    summaryEn: 'Tight foot-to-foot interior wall with twin wings seals edge speed rushers for a clean 45-yard strike.',
    summaryZh: '内线肩并肩构筑密闭人墙，双翼封死边路飞扑，护航 45 码精准任意球。',
    offense: [
      p('TE', 'LW', 105.6, 34, [104.5, 36]),
      p('OT', 'LT', 106.4, 39.5, [105.5, 40]),
      p('G', 'LG', 106.8, 44.8, [106, 45]),
      p('LS', 'LS', 107.2, 50.0, [106.5, 50]),
      p('G', 'RG', 106.8, 55.2, [106, 55]),
      p('OT', 'RT', 106.4, 60.5, [105.5, 60]),
      p('TE', 'RW', 105.6, 66, [104.5, 64]),
      p('FB', 'LUP', 104.2, 31, [103.5, 33]),
      p('FB', 'RUP', 104.2, 69, [103.5, 67]),
      p('P', 'H', 97.5, 50.0, [97.5, 50.0]),
      p('K', 'K', 92.5, 54.0, [95.0, 52.0], [97.2, 50.2]),
    ],
    defense: [
      p('CB', 'LE1', 109.2, 29, [102.5, 38], [98, 47]),
      p('EDGE', 'LE2', 109.2, 36, [105, 39]),
      p('DT', 'DT1', 109.0, 43, [106.5, 44]),
      p('DT', 'NT', 109.0, 50, [106.8, 50]),
      p('DT', 'DT2', 109.0, 57, [106.5, 56]),
      p('EDGE', 'RE2', 109.2, 64, [105, 61]),
      p('CB', 'RE1', 109.2, 71, [102.5, 62], [98, 53]),
      p('LB', 'LB1', 112.5, 44, [109, 46]),
      p('LB', 'LB2', 112.5, 56, [109, 54]),
      p('S', 'S1', 118.0, 38, [115, 41]),
      p('S', 'SAFE', 132.0, 50, [136, 50]),
    ],
    branches: [
      {
        labelEn: 'Center Uprights Strike',
        labelZh: '正中门柱稳健射门',
        playerIndex: 10,
        route: [[92.5, 54.0], [95.0, 52.0], [97.2, 50.2]],
        ballTarget: [158, 50],
        ballAction: 'kick',
        noteEn: 'Pure tempo strike straight through the heart of the uprights.',
        noteZh: '稳定助跑节奏，皮球笔直穿过两根黄柱正中。',
      },
      {
        labelEn: 'Right-to-Left Crosswind',
        labelZh: '抗右侧横风修正瞄准',
        playerIndex: 10,
        route: [[92.5, 54.0], [95.2, 52.2], [97.2, 50.4]],
        ballTarget: [158, 54],
        ballAction: 'kick',
        noteEn: 'Aim slightly right upright to let crosswind bring it home.',
        noteZh: '瞄准右门柱借横风自然弧线回正入网。',
      },
      {
        labelEn: 'Low Line-Drive Stinger',
        labelZh: '逆风低平强劲抽射',
        playerIndex: 10,
        route: [[92.5, 54.0], [95.5, 51.8], [97.4, 50.0]],
        ballTarget: [158, 48.5],
        ballAction: 'kick',
        noteEn: 'Drive through heavy headwind with tight launch trajectory.',
        noteZh: '压低出球仰角穿透强劲逆风。',
      },
      {
        labelEn: 'Fake FG Holder Rollout',
        labelZh: '假射门扶球手拉边传球',
        playerIndex: 9,
        route: [[97.5, 50.0], [100, 66], [109, 76]],
        ballTarget: [122, 74],
        ballAction: 'pass',
        noteEn: 'Pop up off the knee and hit the releasing right wing TE.',
        noteZh: '扶球手起身拉边短传突然脱离的右翼近端锋。',
      },
    ],
  },
  {
    id: 'onside-hands',
    nameEn: 'Onside Hands',
    nameZh: '赌博短踢接球特勤',
    formationEn: '10-Yard Onside Hands Unit',
    formationZh: '10 码线接球手特勤阵型',
    side: 'special',
    losX: 62,
    firstDownX: 74,
    focusRole: 'K',
    summaryEn: 'High-hop spin kick targets the 10-yard recovery zone while the hands team builds a front recovery screen.',
    summaryZh: '高弹旋踢直击 10 码争球线，接球手特勤组前排掩护后排确保安全回收球权。',
    offense: [
      p('K', 'K', 56, 50, [60, 52], [62, 54]),
      p('CB', 'L1', 61, 18, [70, 22], [77, 28]),
      p('WR', 'L2', 61, 28, [71, 32], [78, 38]),
      p('S', 'L3', 61, 38, [72, 42], [78, 46]),
      p('LB', 'L4', 61, 45, [72, 48], [76, 52]),
      p('TE', 'R1', 61, 56, [72, 60], [77, 66]),
      p('LB', 'R2', 61, 63, [72, 68], [77, 72]),
      p('S', 'R3', 61, 70, [73, 74], [79, 77]),
      p('WR', 'R4', 61, 78, [74, 80], [80, 82]),
      p('CB', 'R5', 61, 85, [74, 84], [81, 84]),
      p('RB', 'SF', 58, 66, [68, 68], [76, 70]),
    ],
    defense: [
      p('TE', 'F1', 74, 24, [72, 26], [71, 28]),
      p('WR', 'F2', 74, 38, [72, 40], [71, 42]),
      p('TE', 'F3', 74, 52, [72, 54], [71, 56]),
      p('WR', 'F4', 74, 66, [73, 68], [74, 71]),
      p('S', 'F5', 74, 80, [73, 78], [75, 76]),
      p('WR', 'H1', 83, 30, [79, 34]),
      p('RB', 'H2', 83, 48, [79, 50]),
      p('WR', 'H3', 83, 68, [78, 72]),
      p('S', 'H4', 83, 82, [79, 79]),
      p('CB', 'DP1', 96, 42, [92, 44]),
      p('KR', 'DP2', 96, 66, [92, 66]),
    ],
    branches: [
      {
        labelEn: 'High-Bounce Right',
        labelZh: '右侧高弹争球踢',
        playerIndex: 0,
        route: [[56, 50], [60, 53], [62, 55]],
        ballTarget: [77, 74],
        ballAction: 'onside',
        noteEn: 'Drive top of the ball into the turf for a high 12-yard hop to the overloaded side.',
        noteZh: '向下击打球顶制造高弹跳，在 12 码处争抢球权。',
      },
      {
        labelEn: 'Dribble Sideline Spin',
        labelZh: '边线减速内旋短踢',
        playerIndex: 0,
        route: [[56, 50], [60, 54], [62, 58]],
        ballTarget: [76, 86],
        ballAction: 'onside',
        noteEn: 'Skim the ball along the right sideline just past the 10-yard mark.',
        noteZh: '贴近右侧边线精准滚过 10 码线抢先扑球。',
      },
      {
        labelEn: 'Surprise Left Pooched',
        labelZh: '反方向弱侧偷袭短踢',
        playerIndex: 0,
        route: [[56, 50], [60, 47], [62, 44]],
        ballTarget: [76, 26],
        ballAction: 'onside',
        noteEn: 'Cross-body strike opposite the heavy coverage cluster.',
        noteZh: '反脚踢向人数稀少的左侧空当出奇制胜。',
      },
      {
        labelEn: 'Deep Squib Override',
        labelZh: '放弃短踢改为深区地滚球',
        playerIndex: 0,
        route: [[56, 50], [60, 50], [62, 50]],
        ballTarget: [104, 52],
        ballAction: 'kick',
        noteEn: 'Check out of the onside if the hands team aligns too tight.',
        noteZh: '接球手站位过于靠前时果断改踢深区低平球。',
      },
    ],
  },
]

/** Safely fetch a play concept by index (wraps modulo 24) */
export function getPlay(index: number): PlayConcept {
  const n = NFL_PLAYS.length
  const safe = ((Math.floor(index) % n) + n) % n
  return NFL_PLAYS[safe]
}

/** Sample a 2D route polyline at normalized arc-length u in [0, 1] */
export function sampleRoute(points: readonly [number, number][], u: number): [number, number] {
  if (!points.length) return [80, 50]
  if (points.length === 1 || u <= 0) return [points[0][0], points[0][1]]
  if (u >= 1) return [points[points.length - 1][0], points[points.length - 1][1]]

  let totalLen = 0
  const segLens: number[] = []
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0]
    const dy = points[i][1] - points[i - 1][1]
    const len = Math.hypot(dx, dy)
    segLens.push(len)
    totalLen += len
  }
  if (totalLen < 1e-4) return [points[0][0], points[0][1]]

  const target = u * totalLen
  let acc = 0
  for (let i = 0; i < segLens.length; i++) {
    const seg = segLens[i]
    if (acc + seg >= target || i === segLens.length - 1) {
      const local = seg > 1e-4 ? (target - acc) / seg : 1
      const a = points[i]
      const b = points[i + 1]
      return [a[0] + (b[0] - a[0]) * local, a[1] + (b[1] - a[1]) * local]
    }
    acc += seg
  }
  return [points[points.length - 1][0], points[points.length - 1][1]]
}

function clampField(x: number, y: number): [number, number] {
  return [Math.max(4, Math.min(156, x)), Math.max(6, Math.min(94, y))]
}

/** Create a football-realistic tactical branch adjustment when user's role differs from the play's default branch actor */
function adjustRouteForBranch(player: PlayPlayer, side: 'offense' | 'defense', branchIndex: number): [number, number][] {
  if (branchIndex === 0) return player.route
  const base = player.route.length >= 2 ? player.route : [[player.x, player.y], [player.x + (side === 'offense' ? 8 : -8), player.y]] as [number, number][]
  const start = base[0]
  const last = base[base.length - 1]
  const mid = base.length > 2 ? base[1] : [(start[0] + last[0]) * 0.5, (start[1] + last[1]) * 0.5] as [number, number]
  const dir = side === 'offense' ? 1 : -1

  if (branchIndex === 1) {
    // Disciplined / shorter / inside-control variant
    return [
      start,
      clampField(start[0] + (mid[0] - start[0]) * 0.72, start[1] + (mid[1] - start[1]) * 0.72),
      clampField(start[0] + (last[0] - start[0]) * 0.65, last[1] + (start[1] < 50 ? 4 : -4)),
    ]
  }
  if (branchIndex === 2) {
    // Aggressive / vertical / deep-attack variant
    return [
      start,
      clampField(mid[0] + dir * 4, mid[1]),
      clampField(last[0] + dir * 10, last[1] + (start[1] < 50 ? -5 : 5)),
    ]
  }
  // Branch 3: Read / cutback / late switch adjustment
  return [
    start,
    clampField(mid[0], mid[1] + (start[1] < 50 ? 3 : -3)),
    clampField(last[0] + dir * 3, last[1] + (start[1] < 50 ? 11 : -11)),
  ]
}

function findPlayerIndex(list: PlayPlayer[], role: string): number {
  const exact = list.findIndex(pl => pl.role === role)
  if (exact >= 0) return exact
  // Role-family fallbacks
  if (role === 'FB') {
    const rb = list.findIndex(pl => pl.role === 'RB' || pl.role === 'TE')
    if (rb >= 0) return rb
  }
  if (role === 'KR' || role === 'PR') {
    const ret = list.findIndex(pl => pl.role === 'KR' || pl.role === 'PR' || pl.role === 'WR' || pl.role === 'RB')
    if (ret >= 0) return ret
  }
  if (role === 'LS') {
    const c = list.findIndex(pl => pl.role === 'LS' || pl.role === 'C')
    if (c >= 0) return c
  }
  if (role === 'K' || role === 'P') {
    const kp = list.findIndex(pl => pl.role === 'K' || pl.role === 'P' || pl.role === 'QB')
    if (kp >= 0) return kp
  }
  return -1
}

/**
 * Resolves a PlayConcept with an active role and tactical branch (0..3) so both
 * 2D Playbook SVG and 3D Stadium render the exact same live route & ball target.
 */
export function resolvePlayState(play: PlayConcept, role?: string, branch = 0): ResolvedPlayState {
  const branchIndex = ((Math.floor(branch) % 4) + 4) % 4
  const activeBranch = play.branches[branchIndex]

  const offense = play.offense.map(pl => ({ ...pl, route: pl.route.map(pt => [pt[0], pt[1]] as [number, number]) }))
  const defense = play.defense.map(pl => ({ ...pl, route: pl.route.map(pt => [pt[0], pt[1]] as [number, number]) }))

  const primarySide: 'offense' | 'defense' = play.side === 'defense' ? 'defense' : 'offense'
  const branchTargetList = primarySide === 'defense' ? defense : offense

  // Apply the play's curated branch route to its branch actor
  const branchActorIdx = activeBranch.playerIndex ?? Math.max(0, findPlayerIndex(branchTargetList, play.focusRole))
  if (branchTargetList[branchActorIdx] && activeBranch.route.length >= 2) {
    branchTargetList[branchActorIdx] = {
      ...branchTargetList[branchActorIdx],
      route: activeBranch.route.map(pt => [pt[0], pt[1]] as [number, number]),
    }
  }

  // Determine highlighted player based on requested role (or play.focusRole)
  const wantedRole = role || play.focusRole
  let highlightSide: 'offense' | 'defense' = DEFENSIVE_ROLES.has(wantedRole) ? 'defense' : 'offense'
  if (play.side === 'special' && wantedRole === 'PR') highlightSide = 'defense'

  let highlightIndex = findPlayerIndex(highlightSide === 'defense' ? defense : offense, wantedRole)
  if (highlightIndex < 0) {
    highlightSide = primarySide
    highlightIndex = branchActorIdx
  }

  // If the user is viewing a different player than the branch's featured actor,
  // also give the highlighted player a live branch variation so hovering A/B/C/D responds visibly!
  const isSameAsBranchActor = highlightSide === primarySide && highlightIndex === branchActorIdx
  if (!isSameAsBranchActor) {
    const targetList = highlightSide === 'defense' ? defense : offense
    targetList[highlightIndex] = {
      ...targetList[highlightIndex],
      route: adjustRouteForBranch(targetList[highlightIndex], highlightSide, branchIndex),
    }
  }

  // Determine ball origin (QB, P, K, or Holder depending on play)
  const passer =
    offense.find(pl => pl.role === 'QB') ||
    offense.find(pl => pl.role === 'P' && play.id.includes('punt')) ||
    offense.find(pl => pl.role === 'K') ||
    defense.find(pl => pl.role === 'K') ||
    offense[5] ||
    offense[0]

  const ballStart: [number, number] =
    play.id === 'kickoff-wedge-return'
      ? [defense[10]?.x ?? 112, defense[10]?.y ?? 50]
      : play.id === 'field-goal-protect'
        ? [offense[9]?.x ?? 97.5, offense[9]?.y ?? 50]
        : [passer.x, passer.y]

  const ballAction: BallAction = activeBranch.ballAction ?? (play.side === 'defense' ? 'pass' : 'pass')

  return {
    play,
    branchIndex,
    branch: activeBranch,
    offense,
    defense,
    highlightSide,
    highlightIndex,
    ballStart,
    ballTarget: [activeBranch.ballTarget[0], activeBranch.ballTarget[1]],
    ballAction,
  }
}
