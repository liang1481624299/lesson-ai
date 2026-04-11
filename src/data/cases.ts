import type { CaseTheme, TeachingCase } from '@/types';

// 主题定义
export const caseThemes: CaseTheme[] = [
  { id: 'car', name: '汽车', icon: 'Car', color: '#3b82f6', caseCount: 4 },
  { id: 'bridge', name: '高速桥梁', icon: 'Building2', color: '#8b5cf6', caseCount: 3 },
  { id: 'ar', name: 'AR助教', icon: 'Glasses', color: '#f59e0b', caseCount: 3 },
  { id: 'sports', name: '智慧体育', icon: 'Trophy', color: '#10b981', caseCount: 3 },
  { id: 'agriculture', name: '智慧农业', icon: 'Sprout', color: '#22c55e', caseCount: 2 },
  { id: 'traffic', name: '智慧交通', icon: 'TrafficCone', color: '#ef4444', caseCount: 2 },
];

// 教学案例数据
export const teachingCases: TeachingCase[] = [
  // 汽车主题
  {
    id: 'car-1',
    themeId: 'car',
    title: '新能源汽车的奥秘：从电池到驱动',
    grade: '初中',
    subjects: ['物理', '数学', '美术', '化学'],
    content: {
      background: '随着新能源汽车的普及，学生对电动汽车的原理产生浓厚兴趣。本案例通过探究新能源汽车的核心技术，帮助学生理解能量转换、电路原理等科学概念。',
      objectives: [
        '了解新能源汽车的基本构造和工作原理',
        '理解电能转换为机械能的过程',
        '能够设计并制作简易电动小车',
        '培养环保意识和创新思维'
      ],
      activities: [
        {
          id: 'a1',
          name: '新能源汽车大调查',
          duration: 40,
          description: '学生分组调查身边的新能源汽车，记录品牌、型号、续航等信息',
          steps: ['分组讨论调查方案', '实地观察或网络调研', '整理数据制作图表', '分享调查结果']
        },
        {
          id: 'a2',
          name: '电池能量实验',
          duration: 60,
          description: '通过实验探究电池串联并联对电压电流的影响',
          steps: ['认识电池基本参数', '搭建简单电路', '测量不同连接方式的电压', '记录分析数据']
        },
        {
          id: 'a3',
          name: '创意电动小车制作',
          duration: 80,
          description: '利用废旧材料设计制作电动小车，并进行比赛',
          steps: ['设计小车草图', '选择材料制作车身', '安装电机和电池', '测试改进并比赛']
        }
      ],
      resources: [
        '新能源汽车科普视频',
        '电池实验套件',
        '废旧材料（纸盒、瓶盖等）',
        '小型直流电机',
        '万用表'
      ],
      evaluation: '采用过程性评价与作品评价相结合的方式，关注学生的参与度、合作能力、创新思维和实践技能。',
      reflection: '本案例将科技前沿与学科知识有机结合，学生在动手实践中深入理解了科学原理，建议增加更多数据分析环节。'
    },
    author: '王老师',
    createdAt: '2026-01-15',
    updatedAt: '2026-03-20',
    views: 328,
    likes: 45,
    comments: [
      {
        id: 'c1',
        author: '王老师',
        content: '活动设计很有趣味性，学生参与度很高！',
        createdAt: '2026-02-10'
      }
    ]
  },
  {
    id: 'car-2',
    themeId: 'car',
    title: '智能驾驶中的传感器世界',
    grade: '初中',
    subjects: ['物理', '信息技术', '数学'],
    content: {
      background: '智能驾驶技术依赖各种传感器感知环境，本案例通过探究传感器原理，帮助学生理解物理知识与工程应用的结合。',
      objectives: [
        '了解智能驾驶系统的基本组成',
        '理解超声波、红外、摄像头等传感器的工作原理',
        '能够编程实现简单的障碍物检测',
        '培养工程思维和问题解决能力'
      ],
      activities: [
        {
          id: 'a1',
          name: '传感器类型调研',
          duration: 45,
          description: '调研智能驾驶中使用的各类传感器及其功能',
          steps: ['查阅资料了解传感器类型', '分析各传感器的优缺点', '制作传感器对比表格', '汇报调研成果']
        },
        {
          id: 'a2',
          name: '超声波测距实验',
          duration: 60,
          description: '利用超声波传感器测量距离，理解回声定位原理',
          steps: ['学习超声波原理', '连接Arduino和传感器', '编写测距程序', '测试并校准精度']
        },
        {
          id: 'a3',
          name: '智能避障小车编程',
          duration: 90,
          description: '为小车编写程序，实现自动避障功能',
          steps: ['设计避障算法', '编写控制程序', '调试优化代码', '展示评比']
        }
      ],
      resources: [
        'Arduino开发板',
        '超声波传感器HC-SR04',
        '红外传感器',
        '舵机和电机驱动',
        '智能驾驶科普视频'
      ],
      evaluation: '通过项目作品、程序代码、实验报告和课堂表现综合评价学生的学习成果。',
      reflection: '学生对编程环节兴趣浓厚，但部分学生物理基础薄弱，建议增加前置知识复习环节。'
    },
    author: '余老师',
    createdAt: '2026-02-01',
    updatedAt: '2026-03-15',
    views: 256,
    likes: 38,
    comments: []
  },
  {
    id: 'car-3',
    themeId: 'car',
    title: '汽车空气动力学与流线型设计',
    grade: '高中',
    subjects: ['物理', '数学', '通用技术'],
    content: {
      background: '汽车的外形设计直接影响其空气动力学性能，本案例通过流体力学实验和数学建模，探究最优车身设计方案。',
      objectives: [
        '理解流体力学基本原理',
        '掌握风阻系数的计算方法',
        '能够使用软件进行流体力学仿真',
        '培养科学探究和工程设计能力'
      ],
      activities: [
        {
          id: 'a1',
          name: '风阻现象探究',
          duration: 50,
          description: '通过风洞实验观察不同形状物体的空气阻力',
          steps: ['制作不同形状模型', '设计风洞实验方案', '测量各模型的风阻', '分析形状与阻力的关系']
        },
        {
          id: 'a2',
          name: '流线型车身数学建模',
          duration: 70,
          description: '利用函数曲线设计车身轮廓，计算风阻系数',
          steps: ['学习贝塞尔曲线原理', '用数学函数描述车身轮廓', '建立风阻计算模型', '优化车身设计']
        },
        {
          id: 'a3',
          name: 'CFD仿真分析',
          duration: 90,
          description: '使用计算流体力学软件仿真分析设计方案',
          steps: ['学习CFD软件操作', '导入车身模型', '设置仿真参数', '分析流场结果并优化']
        }
      ],
      resources: [
        '简易风洞装置',
        '3D建模软件',
        'CFD仿真软件（OpenFOAM）',
        '3D打印机',
        '风速仪'
      ],
      evaluation: '综合实验报告、设计方案、仿真结果和答辩表现进行评价。',
      reflection: 'CFD软件学习曲线较陡，建议提供详细操作指南或简化版软件。'
    },
    author: '张老师',
    createdAt: '2025-08-20',
    updatedAt: '2026-03-10',
    views: 189,
    likes: 27,
    comments: []
  },
  {
    id: 'car-4',
    themeId: 'car',
    title: '汽车尾气处理与环境保护',
    grade: '初中',
    subjects: ['化学', '生物', '地理'],
    content: {
      background: '汽车尾气是城市空气污染的主要来源之一，本案例从化学、生物和地理多角度探究汽车尾气的影响及处理技术。',
      objectives: [
        '了解汽车尾气的主要成分及其危害',
        '理解催化转化器的工作原理',
        '探究尾气对植物生长的影响',
        '培养环境保护意识和责任感'
      ],
      activities: [
        {
          id: 'a1',
          name: '尾气成分分析',
          duration: 55,
          description: '通过实验检测模拟尾气的成分',
          steps: ['学习尾气成分知识', '设计检测实验', '进行气体检测', '分析结果']
        },
        {
          id: 'a2',
          name: '催化剂实验探究',
          duration: 65,
          description: '探究不同催化剂对尾气处理的效率',
          steps: ['了解催化原理', '准备催化剂材料', '设计对比实验', '记录分析数据']
        },
        {
          id: 'a3',
          name: '尾气影响生物实验',
          duration: 120,
          description: '长期观察尾气对植物生长的影响（分组持续观察）',
          steps: ['设计对照实验', '准备实验植物', '定期观察记录', '撰写观察报告']
        }
      ],
      resources: [
        '气体检测试剂',
        '催化剂材料（铂、钯等）',
        '实验植物（绿豆等）',
        '透明实验箱',
        '空气质量检测仪'
      ],
      evaluation: '通过实验报告、观察记录、小组汇报和知识测试综合评价。',
      reflection: '生物实验周期较长，需要提前规划时间，建议与学校植物园合作。'
    },
    author: '王老师',
    createdAt: '2026-02-15',
    updatedAt: '2026-03-25',
    views: 215,
    likes: 31,
    comments: []
  },

  // 高速桥梁主题
  {
    id: 'bridge-1',
    themeId: 'bridge',
    title: '桥梁结构中的力学奥秘',
    grade: '初中',
    subjects: ['物理', '数学', '美术'],
    content: {
      background: '桥梁是人类工程技术的杰作，本案例通过探究不同桥梁结构的力学原理，帮助学生理解力的平衡和结构稳定性。',
      objectives: [
        '了解常见桥梁类型及其特点',
        '理解力的分解与平衡原理',
        '能够计算简单桥梁结构的受力',
        '培养工程设计和审美能力'
      ],
      activities: [
        {
          id: 'a1',
          name: '桥梁类型调研',
          duration: 40,
          description: '调研本地及世界著名桥梁，分析其结构特点',
          steps: ['收集桥梁图片资料', '分类整理桥梁类型', '分析各类型优缺点', '制作桥梁图鉴']
        },
        {
          id: 'a2',
          name: '桥梁承重实验',
          duration: 70,
          description: '用纸搭建不同结构桥梁，测试承重能力',
          steps: ['设计桥梁结构', '用纸制作桥梁模型', '进行承重测试', '分析结构强度']
        },
        {
          id: 'a3',
          name: '创意桥梁设计',
          duration: 80,
          description: '设计一座跨河大桥，绘制设计图并制作模型',
          steps: ['确定设计需求', '绘制设计图纸', '制作比例模型', '展示答辩']
        }
      ],
      resources: [
        '桥梁图片和视频资料',
        'A4纸、卡纸',
        '砝码（承重测试）',
        '尺子、剪刀、胶水',
        '桥梁设计软件（可选）'
      ],
      evaluation: '通过模型承重、设计创意、报告质量和团队协作进行评价。',
      reflection: '纸桥制作环节学生参与度高，但部分组设计过于复杂难以实现，建议加强可行性指导。'
    },
    author: '王老师',
    createdAt: '2026-01-10',
    updatedAt: '2026-03-05',
    views: 342,
    likes: 52,
    comments: []
  },
  {
    id: 'bridge-2',
    themeId: 'bridge',
    title: '悬索桥的设计与建造',
    grade: '高中',
    subjects: ['物理', '数学', '通用技术'],
    content: {
      background: '悬索桥是大跨度桥梁的主要形式，本案例深入探究悬索桥的力学原理和工程设计方法。',
      objectives: [
        '理解悬索桥的力学原理',
        '掌握悬链线方程及其应用',
        '能够进行悬索桥的初步设计计算',
        '培养复杂工程问题的解决能力'
      ],
      activities: [
        {
          id: 'a1',
          name: '悬索桥力学分析',
          duration: 60,
          description: '分析悬索桥各部分的受力情况',
          steps: ['学习悬索桥结构', '建立力学模型', '推导悬链线方程', '计算主缆张力']
        },
        {
          id: 'a2',
          name: '主缆形状实验',
          duration: 50,
          description: '通过实验验证悬链线形状',
          steps: ['悬挂链条观察形状', '测量坐标数据', '拟合悬链线方程', '验证理论公式']
        },
        {
          id: 'a3',
          name: '悬索桥设计项目',
          duration: 120,
          description: '完成一座悬索桥的初步设计方案',
          steps: ['确定设计参数', '计算主缆和吊杆', '设计桥塔和锚碇', '编制设计报告']
        }
      ],
      resources: [
        '悬索桥工程案例资料',
        '链条、支架（实验用）',
        '计算软件（MATLAB等）',
        '工程设计手册',
        'CAD制图软件'
      ],
      evaluation: '通过设计报告、计算过程、图纸质量和答辩表现进行评价。',
      reflection: '数学推导难度较大，建议提供详细的推导步骤和示例。'
    },
    author: '王老师',
    createdAt: '2026-02-05',
    updatedAt: '2026-03-18',
    views: 178,
    likes: 24,
    comments: []
  },
  {
    id: 'bridge-3',
    themeId: 'bridge',
    title: '智能桥梁健康监测系统',
    grade: '小学',
    subjects: ['科学', '信息技术', '数学'],
    content: {
      background: '现代桥梁配备各种传感器实时监测健康状况，本案例让学生了解智能监测系统的基本原理。',
      objectives: [
        '了解桥梁健康监测的重要性',
        '认识各类传感器及其功能',
        '能够制作简单的监测装置',
        '培养数据意识和安全意识'
      ],
      activities: [
        {
          id: 'a1',
          name: '桥梁安全小调查',
          duration: 35,
          description: '调查身边的桥梁，了解安全检查方式',
          steps: ['观察附近桥梁', '采访相关人员', '了解检查项目', '记录调查结果']
        },
        {
          id: 'a2',
          name: '传感器认识实验',
          duration: 55,
          description: '认识并使用应变片、加速度计等传感器',
          steps: ['学习传感器原理', '连接传感器和显示器', '测量桥梁模型数据', '记录分析结果']
        },
        {
          id: 'a3',
          name: '迷你监测系统制作',
          duration: 75,
          description: '为桥梁模型制作简易监测系统',
          steps: ['设计监测方案', '安装传感器', '编写显示程序', '测试演示']
        }
      ],
      resources: [
        '桥梁安全科普视频',
        '应变片传感器',
        '加速度传感器',
        'Arduino开发板',
        '桥梁模型套件'
      ],
      evaluation: '通过作品完成度、数据准确性、展示效果和小组合作进行评价。',
      reflection: '传感器连接对部分学生有难度，建议准备更详细的接线图。'
    },
    author: '周芳老师',
    createdAt: '2026-01-25',
    updatedAt: '2026-03-12',
    views: 267,
    likes: 41,
    comments: []
  },

  // AR助教主题
  {
    id: 'ar-1',
    themeId: 'ar',
    title: 'AR探索人体奥秘',
    grade: '小学',
    subjects: ['科学', '美术', '信息技术'],
    content: {
      background: 'AR技术能够将虚拟人体模型叠加到现实空间，本案例利用AR技术帮助学生直观了解人体结构。',
      objectives: [
        '了解AR技术的基本原理',
        '认识人体主要器官及其功能',
        '能够使用AR应用进行探索学习',
        '培养科学探究兴趣和数字素养'
      ],
      activities: [
        {
          id: 'a1',
          name: 'AR技术初体验',
          duration: 40,
          description: '体验各种AR应用，感受增强现实的魅力',
          steps: ['介绍AR技术', '体验AR游戏', '讨论AR特点', '畅想应用场景']
        },
        {
          id: 'a2',
          name: 'AR人体探索',
          duration: 60,
          description: '使用AR应用观察人体器官模型',
          steps: ['学习AR应用操作', '分组探索人体系统', '记录器官信息', '分享发现']
        },
        {
          id: 'a3',
          name: '创意AR人体绘本',
          duration: 80,
          description: '制作带AR触发的人体知识绘本',
          steps: ['设计绘本内容', '绘制器官插图', '制作AR触发标记', '展示互动绘本']
        }
      ],
      resources: [
        'AR人体解剖应用',
        '平板电脑或手机',
        '绘本制作材料',
        '人体器官图片',
        'AR开发平台（可选）'
      ],
      evaluation: '通过参与度、知识掌握、创意表现和作品质量进行评价。',
      reflection: 'AR体验环节学生非常兴奋，需要注意课堂秩序管理。'
    },
    author: '吴敏老师',
    createdAt: '2026-02-10',
    updatedAt: '2026-03-22',
    views: 389,
    likes: 58,
    comments: []
  },
  {
    id: 'ar-2',
    themeId: 'ar',
    title: 'AR化学分子可视化',
    grade: '高中',
    subjects: ['化学', '信息技术'],
    content: {
      background: '化学分子的三维结构难以理解，AR技术可以将抽象的分子结构可视化，帮助学生建立空间概念。',
      objectives: [
        '理解分子结构的空间构型',
        '掌握VSEPR理论',
        '能够使用AR工具观察分子结构',
        '培养空间想象能力和科学思维'
      ],
      activities: [
        {
          id: 'a1',
          name: '分子结构理论学习',
          duration: 50,
          description: '学习价层电子对互斥理论和杂化轨道理论',
          steps: ['复习 Lewis 结构', '学习 VSEPR 理论', '预测分子构型', '总结规律']
        },
        {
          id: 'a2',
          name: 'AR分子模型观察',
          duration: 60,
          description: '使用AR应用观察各类分子的三维结构',
          steps: ['安装AR化学应用', '观察简单分子', '分析复杂分子', '验证理论预测']
        },
        {
          id: 'a3',
          name: '分子模型AR制作',
          duration: 90,
          description: '使用AR工具创建自定义分子模型',
          steps: ['选择目标分子', '创建3D模型', '设置AR展示', '分享交流']
        }
      ],
      resources: [
        'AR化学应用（如Elements 4D）',
        '分子模型套件',
        '3D建模软件',
        'AR开发工具',
        '化学教科书'
      ],
      evaluation: '通过理论测试、AR操作能力、模型质量和学习态度进行评价。',
      reflection: 'AR工具大大提升了学生对分子结构的理解，建议增加更多互动功能。'
    },
    author: '郑辉老师',
    createdAt: '2026-01-30',
    updatedAt: '2026-03-15',
    views: 234,
    likes: 36,
    comments: []
  },
  {
    id: 'ar-3',
    themeId: 'ar',
    title: 'AR历史场景重现',
    grade: '初中',
    subjects: ['历史', '美术', '信息技术'],
    content: {
      background: 'AR技术可以重现历史场景，让学生身临其境地感受历史，本案例利用AR技术进行沉浸式历史教学。',
      objectives: [
        '了解AR在历史教学中的应用',
        '深入理解特定历史事件',
        '能够制作简单的AR历史场景',
        '培养历史思维和数字创作能力'
      ],
      activities: [
        {
          id: 'a1',
          name: 'AR历史体验',
          duration: 45,
          description: '体验AR历史应用，如虚拟博物馆、历史场景重现等',
          steps: ['介绍AR历史应用', '分组体验不同场景', '记录体验感受', '讨论应用价值']
        },
        {
          id: 'a2',
          name: '历史事件深度探究',
          duration: 65,
          description: '选择一个历史事件，利用AR资源深入学习',
          steps: ['选择研究主题', '查阅AR资源', '分析历史细节', '撰写研究报告']
        },
        {
          id: 'a3',
          name: 'AR历史场景创作',
          duration: 100,
          description: '小组合作制作一个AR历史场景',
          steps: ['确定场景主题', '编写场景脚本', '制作AR内容', '展示互评']
        }
      ],
      resources: [
        'AR历史应用（如Civilisations AR）',
        '历史图片和视频资料',
        'AR创作工具',
        '3D模型资源库',
        '历史文献资料'
      ],
      evaluation: '通过研究报告、AR作品、展示效果和团队协作进行评价。',
      reflection: 'AR历史场景创作难度较大，建议提供模板和详细教程。'
    },
    author: '王老师',
    createdAt: '2025-06-20',
    updatedAt: '2026-03-28',
    views: 298,
    likes: 43,
    comments: []
  },

  // 智慧体育主题
  {
    id: 'sports-1',
    themeId: 'sports',
    title: '运动数据科学分析',
    grade: '初中',
    subjects: ['体育', '数学', '信息技术'],
    content: {
      background: '现代体育训练越来越依赖数据分析，本案例通过采集和分析运动数据，帮助学生科学地进行体育锻炼。',
      objectives: [
        '了解运动数据采集技术',
        '掌握基本的数据分析方法',
        '能够根据数据调整训练计划',
        '培养科学锻炼的习惯'
      ],
      activities: [
        {
          id: 'a1',
          name: '运动数据采集',
          duration: 50,
          description: '使用智能手环等设备采集运动数据',
          steps: ['学习设备使用', '设计采集方案', '进行运动测试', '导出数据']
        },
        {
          id: 'a2',
          name: '数据分析与可视化',
          duration: 70,
          description: '分析运动数据，制作可视化图表',
          steps: ['导入数据到软件', '计算统计指标', '制作图表', '分析趋势']
        },
        {
          id: 'a3',
          name: '个性化训练方案',
          duration: 60,
          description: '根据数据分析结果制定个人训练计划',
          steps: ['分析个人数据', '设定训练目标', '制定训练计划', '分享交流']
        }
      ],
      resources: [
        '智能手环或运动手表',
        '数据分析软件（Excel等）',
        '心率监测设备',
        '跑步机或运动场地',
        '运动生理知识资料'
      ],
      evaluation: '通过数据分析报告、训练计划和实际效果进行评价。',
      reflection: '数据采集环节设备数量有限，建议分组轮流使用或让学生自带设备。'
    },
    author: '王老师',
    createdAt: '2026-01-18',
    updatedAt: '2026-03-08',
    views: 312,
    likes: 47,
    comments: []
  },
  {
    id: 'sports-2',
    themeId: 'sports',
    title: '智能裁判系统探究',
    grade: '高中',
    subjects: ['体育', '物理', '信息技术'],
    content: {
      background: '智能裁判系统在体育赛事中应用越来越广泛，本案例探究鹰眼、VAR等技术的原理和应用。',
      objectives: [
        '了解智能裁判系统的技术原理',
        '理解图像识别和追踪技术',
        '能够分析裁判判罚的准确性',
        '培养批判性思维和技术素养'
      ],
      activities: [
        {
          id: 'a1',
          name: '智能裁判系统调研',
          duration: 55,
          description: '调研各类智能裁判系统的原理和应用',
          steps: ['查阅资料', '观看案例视频', '分析技术原理', '制作调研报告']
        },
        {
          id: 'a2',
          name: '运动追踪实验',
          duration: 75,
          description: '使用摄像头和软件实现简单的运动追踪',
          steps: ['学习追踪原理', '设置实验环境', '录制运动视频', '分析追踪结果']
        },
        {
          id: 'a3',
          name: '裁判判罚案例分析',
          duration: 65,
          description: '分析真实比赛中的争议判罚，讨论技术辅助的价值',
          steps: ['收集争议案例', '分析判罚过程', '讨论技术作用', '撰写评论文章']
        }
      ],
      resources: [
        '智能裁判系统视频',
        '高速摄像头',
        '运动追踪软件',
        '体育赛事录像',
        '技术原理文档'
      ],
      evaluation: '通过调研报告、实验结果、案例分析和课堂讨论进行评价。',
      reflection: '学生对VAR讨论热烈，建议增加辩论环节深化理解。'
    },
    author: '王老师',
    createdAt: '2025-09-12',
    updatedAt: '2026-03-20',
    views: 245,
    likes: 34,
    comments: []
  },
  {
    id: 'sports-3',
    themeId: 'sports',
    title: '体感游戏与运动学习',
    grade: '小学',
    subjects: ['体育', '信息技术', '音乐'],
    content: {
      background: '体感游戏将运动与游戏结合，本案例利用体感技术激发学生运动兴趣，学习运动技能。',
      objectives: [
        '了解体感技术的基本原理',
        '掌握基本的运动技能',
        '能够使用体感设备进行运动学习',
        '培养运动兴趣和节奏感'
      ],
      activities: [
        {
          id: 'a1',
          name: '体感游戏体验',
          duration: 45,
          description: '体验各类体感运动游戏',
          steps: ['介绍体感设备', '分组体验游戏', '记录游戏体验', '分享感受']
        },
        {
          id: 'a2',
          name: '舞蹈动作学习',
          duration: 60,
          description: '使用体感游戏学习舞蹈动作',
          steps: ['选择舞蹈游戏', '跟随屏幕学习', '分组练习', '展示表演']
        },
        {
          id: 'a3',
          name: '创意体感运动设计',
          duration: 70,
          description: '设计一个原创的体感运动游戏',
          steps: ['讨论设计思路', '制定游戏规则', '制作简单原型', '试玩改进']
        }
      ],
      resources: [
        '体感游戏设备（如Switch、Xbox Kinect）',
        '舞蹈游戏软件',
        '运动场地',
        '音响设备',
        '设计用纸笔'
      ],
      evaluation: '通过参与度、技能掌握、创意设计和团队合作进行评价。',
      reflection: '体感游戏深受学生喜爱，但要注意控制游戏时间，避免过度沉迷。'
    },
    author: '王老师',
    createdAt: '2026-01-22',
    updatedAt: '2026-03-14',
    views: 356,
    likes: 53,
    comments: []
  },

  // 智慧农业主题
  {
    id: 'agri-1',
    themeId: 'agriculture',
    title: '智能温室大棚设计',
    grade: '初中',
    subjects: ['生物', '信息技术', '物理'],
    content: {
      background: '智能温室利用传感器和自动控制系统实现精准农业，本案例设计并制作简易智能温室模型。',
      objectives: [
        '了解智能温室的工作原理',
        '理解植物生长与环境因素的关系',
        '能够制作简易的自动控制系统',
        '培养创新思维和工程实践能力'
      ],
      activities: [
        {
          id: 'a1',
          name: '温室环境探究',
          duration: 50,
          description: '探究温度、湿度、光照对植物生长的影响',
          steps: ['设计对比实验', '准备实验材料', '控制变量观察', '记录分析数据']
        },
        {
          id: 'a2',
          name: '传感器应用实验',
          duration: 70,
          description: '使用温湿度、光照传感器监测环境',
          steps: ['学习传感器原理', '连接传感器和控制器', '编写监测程序', '测试系统']
        },
        {
          id: 'a3',
          name: '智能温室模型制作',
          duration: 100,
          description: '制作带自动控制的智能温室模型',
          steps: ['设计温室结构', '搭建物理模型', '安装控制系统', '调试演示']
        }
      ],
      resources: [
        '温湿度传感器',
        '光照传感器',
        'Arduino控制器',
        '水泵、风扇等执行器',
        '透明塑料盒、土壤、种子'
      ],
      evaluation: '通过实验报告、系统功能、模型质量和展示效果进行评价。',
      reflection: '控制系统调试需要时间，建议提前准备或简化控制逻辑。'
    },
    author: '王老师',
    createdAt: '2025-10-12',
    updatedAt: '2026-03-18',
    views: 278,
    likes: 42,
    comments: []
  },
  {
    id: 'agri-2',
    themeId: 'agriculture',
    title: '农业机器人探究',
    grade: '小学',
    subjects: ['科学', '信息技术', '美术'],
    content: {
      background: '农业机器人正在改变传统农业，本案例让学生了解农业机器人的类型和功能，培养科技兴农意识。',
      objectives: [
        '了解农业机器人的类型和功能',
        '理解机器人的基本组成',
        '能够设计农业机器人的外观和功能',
        '培养科技兴农意识和创新思维'
      ],
      activities: [
        {
          id: 'a1',
          name: '农业机器人大发现',
          duration: 40,
          description: '调研各种农业机器人，了解其功能',
          steps: ['观看机器人视频', '查阅资料', '分类整理信息', '制作信息卡片']
        },
        {
          id: 'a2',
          name: '机器人结构探究',
          duration: 55,
          description: '拆解简易机器人，了解其内部结构',
          steps: ['观察机器人外观', '拆解分析结构', '认识各部件功能', '组装还原']
        },
        {
          id: 'a3',
          name: '未来农业机器人设计',
          duration: 80,
          description: '设计一款解决农业问题的机器人',
          steps: ['确定设计目标', '绘制设计草图', '制作模型或海报', '展示介绍']
        }
      ],
      resources: [
        '农业机器人视频',
        '简易机器人套件',
        '拆解工具',
        '设计用纸笔',
        '制作材料（纸盒、彩纸等）'
      ],
      evaluation: '通过调研成果、结构分析、设计创意和展示表达进行评价。',
      reflection: '机器人拆解环节需要准备充足的备用零件，防止损坏。'
    },
    author: '王老师',
    createdAt: '2026-01-28',
    updatedAt: '2026-03-10',
    views: 301,
    likes: 46,
    comments: []
  },

  // 智慧交通主题
  {
    id: 'traffic-1',
    themeId: 'traffic',
    title: '智能红绿灯控制系统',
    grade: '初中',
    subjects: ['信息技术', '物理', '数学'],
    content: {
      background: '智能红绿灯根据车流量自动调节，本案例设计并制作一个简易的智能红绿灯控制系统。',
      objectives: [
        '了解智能交通系统的组成',
        '理解车流量检测原理',
        '能够编程实现智能控制',
        '培养系统思维和编程能力'
      ],
      activities: [
        {
          id: 'a1',
          name: '交通流量调查',
          duration: 45,
          description: '调查学校附近路口的车流量规律',
          steps: ['选择调查路口', '设计记录表格', '实地观察记录', '分析流量规律']
        },
        {
          id: 'a2',
          name: '车流量检测实验',
          duration: 65,
          description: '使用传感器检测车流量',
          steps: ['学习传感器原理', '搭建检测装置', '编写计数程序', '测试准确性']
        },
        {
          id: 'a3',
          name: '智能红绿灯制作',
          duration: 85,
          description: '制作根据车流量调节的智能红绿灯',
          steps: ['设计控制逻辑', '连接LED灯和传感器', '编写控制程序', '测试优化']
        }
      ],
      resources: [
        '红外传感器或超声波传感器',
        'Arduino开发板',
        'LED灯（红、黄、绿）',
        '面包板和连接线',
        '交通路口图片'
      ],
      evaluation: '通过调查报告、检测准确性、控制逻辑和作品功能进行评价。',
      reflection: '车流量检测在复杂环境中有干扰，建议简化场景或增加滤波算法。'
    },
    author: '王老师',
    createdAt: '2026-02-15',
    updatedAt: '2026-03-25',
    views: 324,
    likes: 49,
    comments: []
  },
  {
    id: 'traffic-2',
    themeId: 'traffic',
    title: '城市交通拥堵分析与优化',
    grade: '高中',
    subjects: ['地理', '数学', '信息技术'],
    content: {
      background: '城市交通拥堵是复杂的城市病，本案例从多维度分析拥堵原因，提出优化方案。',
      objectives: [
        '了解城市交通拥堵的成因',
        '掌握交通流理论和分析方法',
        '能够使用软件模拟交通流',
        '培养系统分析和问题解决能力'
      ],
      activities: [
        {
          id: 'a1',
          name: '拥堵现状调研',
          duration: 60,
          description: '调研本地交通拥堵的时间、空间分布特征',
          steps: ['收集交通数据', '分析拥堵规律', '绘制热力图', '识别拥堵节点']
        },
        {
          id: 'a2',
          name: '交通流模拟',
          duration: 80,
          description: '使用仿真软件模拟交通流，分析拥堵形成机制',
          steps: ['学习仿真软件', '建立道路模型', '设置交通参数', '运行分析结果']
        },
        {
          id: 'a3',
          name: '优化方案设计',
          duration: 90,
          description: '针对拥堵问题提出优化方案并验证',
          steps: ['分析拥堵原因', '提出改进措施', '仿真验证效果', '撰写建议报告']
        }
      ],
      resources: [
        '交通仿真软件（如SUMO、VISSIM）',
        '城市交通地图',
        '交通流量数据',
        'GIS软件',
        '统计分析工具'
      ],
      evaluation: '通过调研报告、仿真分析、方案质量和答辩表现进行评价。',
      reflection: '仿真软件学习需要较多时间，建议提供详细教程或简化版软件。'
    },
    author: '王老师',
    createdAt: '2026-01-12',
    updatedAt: '2026-03-05',
    views: 198,
    likes: 29,
    comments: []
  }
];

// 获取主题下的所有案例
export const getCasesByTheme = (themeId: string): TeachingCase[] => {
  return teachingCases.filter(c => c.themeId === themeId);
};

// 获取案例详情
export const getCaseById = (caseId: string): TeachingCase | undefined => {
  return teachingCases.find(c => c.id === caseId);
};

// 添加新案例
export const addCase = (newCase: TeachingCase): void => {
  teachingCases.push(newCase);
  // 更新主题案例数
  const theme = caseThemes.find(t => t.id === newCase.themeId);
  if (theme) {
    theme.caseCount++;
  }
};

// 更新案例
export const updateCase = (updatedCase: TeachingCase): void => {
  const index = teachingCases.findIndex(c => c.id === updatedCase.id);
  if (index !== -1) {
    teachingCases[index] = updatedCase;
  }
};

// 删除案例
export const deleteCase = (caseId: string): void => {
  const index = teachingCases.findIndex(c => c.id === caseId);
  if (index !== -1) {
    const themeId = teachingCases[index].themeId;
    teachingCases.splice(index, 1);
    // 更新主题案例数
    const theme = caseThemes.find(t => t.id === themeId);
    if (theme) {
      theme.caseCount--;
    }
  }
};

// 添加评论
export const addComment = (caseId: string, comment: { id: string; author: string; content: string; createdAt: string }): void => {
  const caseItem = teachingCases.find(c => c.id === caseId);
  if (caseItem) {
    caseItem.comments.push(comment as any);
  }
};
