// ==UserScript==
// @name         NodeSeek Issue Templates
// @namespace    https://www.nodeseek.com/
// @version      1.4.59
// @description  在 NodeSeek 发帖或编辑帖页面用表单生成交易帖，并回填 Markdown 编辑器。
// @author       vico
// @updateURL    https://github.com/ruoqianfengshao/nodeseek-issue-template/releases/latest/download/NodeSeek.Issue.Templates.min.user.js
// @downloadURL  https://github.com/ruoqianfengshao/nodeseek-issue-template/releases/latest/download/NodeSeek.Issue.Templates.min.user.js
// @match        https://www.nodeseek.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @connect      api.nodeimage.com
// @connect      *.workers.dev
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

const APP_ID = 'nsit-app';
  const VERSION = '1.4.59';
  const NODEIMAGE_KEY = 'nsit-nodeimage-api-key';
  const RUNTIME_KEY = '__nodeSeekIssueTemplatesRuntime__';
  const STORAGE_KEY = 'nsit-single-server-draft-v1';
  const BUY_STORAGE_KEY = 'nsit-buy-draft-v1';
  const BUY_PERSONALIZATION_KEY = 'nsit-buy-personalization-v1';
  const TG_CONTACT_KEY = 'nsit-tg-contact-v1';
  const CARD_TOGGLE_KEY = 'nsit-generate-value-card';
  const PERSONALIZATION_KEY = 'nsit-personalization-v1';
  const FEATURE_FLAGS_KEY = 'nsit-feature-flags-v1';
  // 功能开关：只决定对应界面要不要出现，后台逻辑照常运行。键不存在时按开启处理。
  const FEATURE_FLAGS = [
    ['editorTemplates', '出鸡模板', '发帖 / 回帖编辑器里的「出🐔模板」入口'],
    ['buyTemplate', '收鸡模板', '编辑器里的「收🐔模板」入口'],
    ['calculator', '价值计算', '回帖 / 私信编辑器里的计算器入口'],
    ['adminCall', '呼叫管理', '回帖编辑器里的「呼叫管理」下拉入口'],
    ['lucky', '抽奖配置', '编辑器里的「抽奖配置」入口'],
    ['luckyNotify', '抽奖与中奖通知', '个人统计里的「抽奖 / 中奖」入口，以及帖子的开奖公告按钮'],
    ['tradeStatus', '交易状态', '帖子页 #0 楼旁的「已出 / 已收」按钮'],
    ['repliedPosts', '我的回复', '帖子页和列表页的回复楼层标记'],
    ['postFilter', '关键字过滤', '列表页的关键字过滤入口'],
  ];
  const DEFAULT_FEATURE_FLAGS = Object.fromEntries(FEATURE_FLAGS.map(([key]) => [key, true]));
  const REPLIED_POSTS_STORAGE_KEY = 'nsit-replied-posts-v1';
  const POST_FILTER_RULES_STORAGE_KEY = 'nsit-post-filter-rules-v1';
  const POST_FILTER_RUNTIME_KEY = '__nodeSeekIssueTemplatesPostFilters__';
  const COMMENT_LISTENER_KEY = '__nodeSeekIssueTemplatesCommentListener__';
  const TRADE_STATUS_RUNTIME_KEY = '__nodeSeekIssueTemplatesTradeStatus__';
  const VALUE_CARD_STYLES = [
    ['stardew-spring', '星露谷 · 春'],
    ['stardew-summer', '星露谷 · 夏'],
    ['stardew-autumn', '星露谷 · 秋'],
    ['stardew-winter', '星露谷 · 冬'],
    ['tank', '坦克大战'],
    ['custom', '自定义背景'],
  ];
  const VALUE_CARD_BACKGROUNDS = {
    'stardew-spring': 'https://raw.githubusercontent.com/ruoqianfengshao/nodeseek-issue-template/main/assets/value-cards/stardew-spring.jpg',
    'stardew-summer': 'https://raw.githubusercontent.com/ruoqianfengshao/nodeseek-issue-template/main/assets/value-cards/stardew-summer.jpg',
    'stardew-autumn': 'https://raw.githubusercontent.com/ruoqianfengshao/nodeseek-issue-template/main/assets/value-cards/stardew-autumn.jpg',
    'stardew-winter': 'https://raw.githubusercontent.com/ruoqianfengshao/nodeseek-issue-template/main/assets/value-cards/stardew-winter.jpg',
    tank: 'https://raw.githubusercontent.com/ruoqianfengshao/nodeseek-issue-template/main/assets/value-cards/tank.png',
  };
  const RENEWAL_FIELD_OPTIONS = [
    ['renewal', '续费金额 / 周期'], ['expiryDate', '到期日期'], ['tradeDate', '交易日期'], ['remainingValue', '剩余价值'],
  ];
  const DEFAULT_RENEWAL_FIELDS = RENEWAL_FIELD_OPTIONS.map(([name]) => name);
  const MACHINE_FIELDS = ['vendor', 'model', 'cpu', 'memory', 'disk', 'bandwidth', 'traffic', 'remainingTraffic', 'renewalCycle', 'renewalAmount', 'currency', 'expiryDate', 'tradeDate', 'nqUrl', 'tqUrl', 'askingPrice', 'askingPremium', 'remarks'];
  // 表单里没有填值时的默认项：新增单机、打开草稿、套用配置库记录都会走这里。
  const MACHINE_FIELD_DEFAULTS = { currency: 'USD 美元', renewalCycle: '月付' };
  const RATE_CACHE_KEY = 'nsit-cny-rates-v1';
  const RATE_TABLE_KEY = 'nsit-rate-table-v1';
  const MACHINE_CATALOG_API_URL = 'https://nsit-machine-catalog.ruoqianfengshao.workers.dev';
  const MACHINE_CATALOG_FIELDS = ['vendor', 'model', 'cpu', 'memory', 'disk', 'bandwidth', 'traffic', 'renewalCycle', 'renewalAmount', 'currency'];
  const CURRENCY_CODES = { 'CNY 人民币': 'CNY', 'USD 美元': 'USD', 'EUR 欧元': 'EUR', 'GBP 英镑': 'GBP', 'JPY 日元': 'JPY', 'KRW 韩元': 'KRW', 'AUD 澳元': 'AUD', 'HKD 港元': 'HKD', 'TWD 新台币': 'TWD', 'CAD 加拿大元': 'CAD', 'SGD 新加坡元': 'SGD' };
  // 计算器可换算的币种：比主表单宽，覆盖常见交易地区；全部在 open.er-api 的汇率表里。
  const CALC_CURRENCIES = {
    'CNY 人民币': 'CNY', 'USD 美元': 'USD', 'EUR 欧元': 'EUR', 'GBP 英镑': 'GBP',
    'JPY 日元': 'JPY', 'KRW 韩元': 'KRW', 'HKD 港元': 'HKD', 'TWD 新台币': 'TWD',
    'MOP 澳门元': 'MOP', 'SGD 新加坡元': 'SGD', 'MYR 马来西亚林吉特': 'MYR', 'THB 泰铢': 'THB',
    'PHP 菲律宾比索': 'PHP', 'VND 越南盾': 'VND', 'IDR 印尼盾': 'IDR', 'INR 印度卢比': 'INR',
    'AUD 澳元': 'AUD', 'NZD 新西兰元': 'NZD', 'CAD 加拿大元': 'CAD', 'CHF 瑞士法郎': 'CHF',
    'SEK 瑞典克朗': 'SEK', 'NOK 挪威克朗': 'NOK', 'DKK 丹麦克朗': 'DKK', 'PLN 波兰兹罗提': 'PLN',
    'CZK 捷克克朗': 'CZK', 'RUB 卢布': 'RUB', 'TRY 土耳其里拉': 'TRY', 'AED 迪拉姆': 'AED',
    'SAR 里亚尔': 'SAR', 'BRL 巴西雷亚尔': 'BRL', 'MXN 墨西哥比索': 'MXN', 'ZAR 南非兰特': 'ZAR',
  };
  const CYCLE_MONTHS = { '月付': 1, '季付': 3, '半年付': 6, '年付': 12, '两年付': 24, '三年付': 36, '五年付': 60 };
  const OPTIONS = {
    vendors: ['搬瓦工', 'DMIT', 'RackNerd', 'Vultr', 'CloudCone', 'BuyVM', 'Hetzner', 'Linode', 'DigitalOcean', 'Lightlayer', '狗妈咪', '奶爸', 'Vmiss', '阿里云', '腾讯云', '火山云', '华为云'],
    cpu: ['0.5C', '1C', '2C', '3C', '4C', '5C', '6C', '7C', '8C'],
    memory: ['0.5G', '1G', '2G', '3G', '4G', '6G', '8G'],
    disk: ['1G', '2G', '4G', '5G', '10G', '20G', '50G', '100G'],
    bandwidth: ['10M', '20M', '30M', '40M', '50M', '100M', '200M', '500M', '1G'],
    traffic: ['150G', '200G', '300G', '400G', '500G', '1T', '2T', '4T', '不限流量'],
    renewalCycle: ['月付', '季付', '半年付', '年付', '两年付', '三年付', '五年付'],
  };
  const VENDOR_ICONS = {
    DMIT: 'https://www.dmit.io/favicon.ico',
    RackNerd: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/racknerd.png',
    Vultr: 'https://cdn.simpleicons.org/vultr',
    CloudCone: 'https://cloudcone.com/wp-content/uploads/2017/06/cropped-logo-2-32x32.png',
    BuyVM: 'https://buyvm.net/favicon.ico',
    Hetzner: 'https://cdn.simpleicons.org/hetzner',
    Linode: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/linode.png',
    DigitalOcean: 'https://cdn.simpleicons.org/digitalocean',
    Lightlayer: 'https://www.lightlayer.net/favicon.ico',
    '狗妈咪': 'https://gomami.io/templates/webflow/images/favicon.png',
    '奶爸': 'https://neburst.com/favicon.svg',
    Vmiss: 'https://cdn.nodeimage.com/i/eT6R4CDGq0OyDcCtbTZ9MNZEYkXHNLr7.png',
    '阿里云': 'https://cdn.simpleicons.org/alibabacloud',
    '腾讯云': 'https://cloudcache.tencent-cloud.com/qcloud/favicon.ico?t=201902181234',
    '火山云': 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/volcengine.png',
    '华为云': 'https://cdn.simpleicons.org/huawei',
  };

  const fields = [
    ['postTitle', '帖子标题', 'text', '会根据填写内容自动生成，也可手动修改'],
    ['vendor', '厂商', 'list', '输入或选择厂商', 'vendors'],
    ['model', '型号', 'text', '请输入并查询'],
    ['cpu', 'CPU', 'list', '输入或选择', 'cpu'],
    ['memory', '内存', 'list', '输入或选择', 'memory'],
    ['disk', '硬盘', 'list', '输入或选择', 'disk'],
    ['bandwidth', '带宽', 'list', '输入或选择', 'bandwidth'],
    ['traffic', '流量', 'list', '输入或选择', 'traffic'],
    ['renewalCycle', '续费周期', 'list', '输入或选择', 'renewalCycle'],
    ['renewalAmount', '续费金额', 'number', '0.00'],
    ['currency', '币种', 'select', '', ['CNY 人民币', 'USD 美元', 'EUR 欧元', 'GBP 英镑', 'JPY 日元', 'KRW 韩元', 'AUD 澳元', 'HKD 港元', 'TWD 新台币', 'CAD 加拿大元', 'SGD 新加坡元']],
    ['expiryDate', '到期日期', 'date'],
    ['tradeDate', '交易日期', 'date'],
    ['nqUrl', 'NQ 地址', 'url', 'https://...'],
    ['tqUrl', 'TQ 地址', 'url', 'https://...'],
    ['tgContact', 'TG 联系', 'text', '@username 或 https://t.me/...'],
    ['askingPrice', '预出总价（人民币）', 'number', '一口价'],
    ['askingPremium', '预出溢价（人民币）', 'number', '请输入溢价'],
    ['remarks', '单机备注', 'textarea', '补充说明'],
    ['postRemarks', '整贴备注', 'textarea', '适用于整帖的补充说明'],
  ];
  const PRESET_TRANSFER_TAGS = ['原邮出', '改邮出', '实名', '包中介', '不包中介', '包 push', '不包 push', '先机后款', '先款后机', '支付宝口令红包', '无 PP 争议'];
  const TRANSFER_TAG_GROUPS = { '原邮出': 'transfer', '改邮出': 'transfer', '包中介': 'broker', '不包中介': 'broker', '包 push': 'push', '不包 push': 'push', '先机后款': 'payment', '先款后机': 'payment' };
  const TITLE_FIELD_OPTIONS = [
    ...fields.filter(([name]) => name !== 'postTitle').map(([name, label]) => [name, label]),
    ['transferTags', '转让标签'],
  ];
  const DEFAULT_TITLE_FIELDS = ['askingPrice', 'vendor', 'model', 'cpu', 'memory', 'disk', 'bandwidth', 'traffic'];
  const OPTIONAL_FIELDS = new Set(['nqUrl', 'tqUrl', 'tgContact', 'remarks', 'postRemarks', 'askingPrice', 'askingPremium']);
  const BUY_PRICE_MODES = [
    ['remainingValue', '剩余价值收'], ['discount', '剩余价值折收'], ['premium', '剩余价值加价收'], ['total', '总价收'], ['remainingValueMinus', '剩余价值减额收'], ['offer', '带价聊'],
  ];
  const BUY_PRESET_TAGS = ['原邮', '改邮', '包中介', '不包中介', '先机后款', '先款后机', '站内私信'];
  const BUY_TAG_GROUPS = { 原邮: 'transfer', 改邮: 'transfer', 包中介: 'broker', 不包中介: 'broker', 先机后款: 'payment', 先款后机: 'payment', 站内私信: 'contact' };
  const BUY_TITLE_FIELD_OPTIONS = [['price', '收购方式'], ['vendor', '厂商'], ['model', '型号'], ['cpu', 'CPU'], ['memory', '内存'], ['disk', '硬盘'], ['bandwidth', '带宽'], ['traffic', '流量'], ['renewal', '续费金额 / 周期'], ['tags', '交易标签']];
  const DEFAULT_BUY_TITLE_FIELDS = ['price', 'vendor', 'model', 'cpu', 'memory', 'disk', 'bandwidth', 'traffic'];
  const LUCKY_ARMED_KEY = 'nsit-lucky-armed-v1';
  const LUCKY_DONE_KEY = 'nsit-lucky-done-v1';
  const LUCKY_RUNTIME_KEY = '__nodeSeekIssueTemplatesLucky__';
  const LUCKY_DEFAULT_HOURS = 24;
  const LUCKY_DEFAULT_LINK_TEXT = '点此查看';
  const LUCKY_DEFAULT_HEADING = '# 🎁 抽奖信息';
  const LUCKY_POST_ID_PLACEHOLDER = '__POST_ID__';
  const LUCKY_SUBMIT_WINDOW = 10 * 60 * 1000;
  const LUCKY_REPLY_OPTIONS = [['any', '任意回复'], ['contains', '包含回复'], ['exact', '固定回复']];
  // 互动条件只保留点赞：版规明确允许抽奖贴要点赞，不允许要鸡腿。
  const LUCKY_INTERACTION_OPTIONS = [['like', '点赞']];
  const LUCKY_POSITION_OPTIONS = [['end', '正文末尾'], ['start', '正文开头']];
  const LUCKY_RECORDS_KEY = 'nsit-lucky-records-v1';
  const LUCKY_NOTIFY_RUNTIME_KEY = '__nodeSeekIssueTemplatesLuckyNotify__';
  const LUCKY_NOTIFY_REVEAL_SLACK = 2000;
  const LUCKY_NOTIFY_RECHECK_MS = 10 * 60 * 1000;

function escapeHtml(value) {
    return String(value || '').replace(/[&<>'"]/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    })[character]);
  }

  function today() {
    const date = new Date();
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 10);
  }

  function fieldLabel(name, label) {
    const icons = {
      askingPremium: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M39 6H9C7.34315 6 6 7.34315 6 9V39C6 40.6569 7.34315 42 9 42H39C40.6569 42 42 40.6569 42 39V9C42 7.34315 40.6569 6 39 6Z"/><path d="M13.4398 29.8347L19.0967 24.1778L23.4847 28.5555L34 18.0001"/><path d="M26 18H34V26"/></svg>`,
      askingPrice: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M4 14C4 12.8954 4.89543 12 6 12H42C43.1046 12 44 12.8954 44 14V40C44 41.1046 43.1046 42 42 42H6C4.89543 42 4 41.1046 4 40V14Z"/><path d="M19 19L24 24L29 19M18 25H30M18 31H30M24 25V35M8 6H40"/></svg>`,
    };
    return icons[name] ? `<span class="nsit-field-icon">${icons[name]}</span>${escapeHtml(label)}` : escapeHtml(label);
  }

  function remainingValueIcon() {
    return `<svg class="nsit-value-heading-icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M40 4H8.0002C6.89565 4 6.00022 4.89541 6.0002 5.99996L5.99955 42C5.99953 43.1045 6.89497 44 7.99955 44H40C41.1046 44 42 43.1046 42 42V6C42 4.89543 41.1046 4 40 4Z"/><path d="M35 10H13V19H35V10Z"/><path d="M12 28L19 35M19 28L12 35M28 35H36M28 29H36"/></svg>`;
  }

  function exchangeRateIcon() {
    return `<svg class="nsit-value-heading-icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 16H29V4L44 19L29 34V24H18V13L4 28L18 44V32H23"/></svg>`;
  }

  function personalizationIconMarkup() {
    return '<svg viewBox="0 0 1024 1024" aria-hidden="true"><path d="M512 42.666667c123.093333 0 241.962667 43.946667 330.24 123.434666C930.688 245.674667 981.333333 354.645333 981.333333 469.333333a256 256 0 0 1-256 256h-96a32.042667 32.042667 0 0 0-25.6 51.2l12.8 17.066667a117.418667 117.418667 0 0 1-32.213333 170.197333A117.333333 117.333333 0 0 1 522.666667 981.333333H512a469.333333 469.333333 0 1 1 0-938.666666z m0 85.333333a384 384 0 1 0 0 768h10.666667a32.042667 32.042667 0 0 0 25.6-51.2l-12.8-17.066667a117.418667 117.418667 0 0 1 32.213333-170.197333A117.333333 117.333333 0 0 1 629.333333 640H725.333333l8.448-0.213333A170.666667 170.666667 0 0 0 896 469.333333c0-89.002667-39.253333-175.36-110.848-239.829333C713.429333 164.906667 615.253333 128 512 128z m-234.666667 341.333333a64 64 0 1 1 0 128 64 64 0 0 1 0-128z m469.333334-85.333333a64 64 0 1 1 0 128 64 64 0 0 1 0-128z m-384-128a64 64 0 1 1 0 128 64 64 0 0 1 0-128z m213.333333-42.666667a64 64 0 1 1 0 128 64 64 0 0 1 0-128z" fill="currentColor"></path></svg>';
  }

  function vendorIconMarkup(value) {
    const initial = escapeHtml((value || '?').trim().slice(0, 1).toUpperCase());
    const icon = VENDOR_ICONS[value];
    return `<i class="nsit-vendor-icon">${icon ? `<img src="${escapeHtml(icon)}" alt="" referrerpolicy="no-referrer">` : ''}<b>${initial}</b></i>`;
  }

  function machineCatalogTriggerMarkup() {
    return '<button type="button" class="nsit-machine-catalog-trigger" data-action="toggle-inline-machine-catalog" aria-label="打开机器列表" title="打开机器列表"><svg viewBox="0 0 1024 1024" aria-hidden="true"><path d="M224.304762 951.398942a290.043034 52.373898 0 1 0 580.086067 0 290.043034 52.373898 0 1 0-580.086067 0Z" fill="#C5C1BD"></path><path d="M404.182011 772.244092h79.102645v155.315696h-79.102645zM472.809877 956.094533h-61.403881c-18.782363 0-34.313933-15.53157-34.313933-34.313933v-12.280776c0-18.782363 15.53157-34.313933 34.313933-34.313933h61.403881c18.782363 0 34.313933 15.53157 34.313933 34.313933v12.280776c0 19.143563-15.53157 34.313933-34.313933 34.313933zM551.551323 772.244092h79.102645v155.315696h-79.102645zM620.179189 956.094533h-61.40388c-18.782363 0-34.313933-15.53157-34.313933-34.313933v-12.280776c0-18.782363 15.53157-34.313933 34.313933-34.313933h61.40388c18.782363 0 34.313933 15.53157 34.313933 34.313933v12.280776c0 19.143563-15.53157 34.313933-34.313933 34.313933z" fill="#EFA124"></path><path d="M131.115344 703.977425l-19.504762-13.725573c-30.340741-21.671958-37.564727-63.932275-15.892769-94.273016L285.347443 328.330159c21.671958-30.340741 63.932275-37.564727 94.273016-15.892769l19.504761 13.725573c30.340741 21.671958 37.564727 63.932275 15.892769 94.273016l-189.990829 267.648677c-20.949559 30.340741-63.571076 37.564727-93.911816 15.892769zM900.469841 703.977425l19.504762-13.725573c30.340741-21.671958 37.564727-63.932275 15.892769-94.273016l-189.990829-267.648677c-21.671958-30.340741-63.932275-37.564727-94.273016-15.892769l-19.504762 13.725573c-30.340741 21.671958-37.564727 63.932275-15.892769 94.273016l189.990829 267.648677c21.310758 30.340741 63.932275 37.564727 94.273016 15.892769z" fill="#F2B121"></path><path d="M832.203175 499.177425c0 202.994004-107.998589 338.804938-315.688184 338.804938-195.047619 0-315.688183-135.810935-315.688183-338.804938S342.416931 103.302998 516.87619 103.302998s315.326984 192.880423 315.326985 395.874427z" fill="#F5D021"></path><path d="M621.623986 403.459612c-28.173545 0-50.929101-28.534744-50.929101-63.571076 0-35.036332 22.755556-63.571076 50.929101-63.571076s50.929101 28.534744 50.9291 63.571076c0.361199 35.036332-22.755556 63.571076-50.9291 63.571076zM409.961199 403.459612c-28.173545 0-50.929101-28.534744-50.9291-63.571076 0-35.036332 22.755556-63.571076 50.9291-63.571076s50.929101 28.534744 50.929101 63.571076c0.361199 35.036332-22.755556 63.571076-50.929101 63.571076z" fill="#1F1204"></path><path d="M514.347795 373.84127c-35.75873 0-65.015873 28.895944-65.015873 67.183069 0 27.089947 29.257143 33.591534 65.015873 33.591534s65.015873-6.862787 65.015873-33.591534c-0.361199-38.648325-29.257143-67.183069-65.015873-67.183069z" fill="#F29D27"></path><path d="M515.070194 443.913933c-24.922751 0-40.454321-9.391182-41.17672-9.752381-4.334392-2.889594-5.779189-8.668783-3.250793-13.003175 2.889594-4.334392 8.668783-5.779189 13.003174-3.250793 1.083598 0.722399 27.812346 15.892769 67.544268-0.722399 4.695591-2.167196 10.47478 0.361199 12.280776 5.05679 2.167196 4.695591-0.361199 10.47478-5.05679 12.280776-16.253968 7.223986-30.70194 9.391182-43.343915 9.391182z" fill="#DA4E2A"></path><path d="M607.898413 81.269841c0-30.340741-24.561552-54.902293-54.902293-54.902292-13.725573 0-26.006349 5.05679-35.75873 13.003174-9.752381-8.307584-22.033157-13.003175-35.75873-13.003174-30.340741 0-54.902293 24.561552-54.902293 54.902292s24.561552 54.902293 54.902293 54.902293c3.973192 0 7.585185-0.361199 11.558377-1.083598v24.922751s88.132628-23.116755 99.691005-40.81552c9.391182-9.752381 15.17037-23.477954 15.170371-37.925926z" fill="#E34227"></path></svg><span>机器列表</span></button>';
  }

  function inputMarkup(field, formId = '') {
    const [name, label, type, placeholder = '', options = []] = field;
    const safeName = escapeHtml(name);
    const form = formId ? ` form="${escapeHtml(formId)}"` : '';
    const hint = placeholder ? ` placeholder="${escapeHtml(placeholder)}"` : '';
    const required = OPTIONAL_FIELDS.has(name) ? '' : ' required';
    if (name === 'traffic') return trafficInputMarkup(form, hint, required, safeName);
    if (type === 'textarea') {
      const rows = name === 'remarks' ? '2' : '3';
      return `<label class="nsit-field nsit-field-wide nsit-field--${safeName}"><span>${fieldLabel(name, label)}</span><textarea name="${safeName}"${form}${hint}${required} rows="${rows}"></textarea></label>`;
    }
    if (type === 'select') {
      const values = options.map((value) => {
        const selected = (name === 'realName' && value === '否') || (name === 'currency' && value === 'USD 美元');
        return `<option value="${escapeHtml(value)}"${selected ? ' selected' : ''}>${escapeHtml(value)}</option>`;
      }).join('');
      return `<label class="nsit-field nsit-field--${safeName}"><span>${fieldLabel(name, label)}</span><select name="${safeName}"${form}${required}>${values}</select></label>`;
    }
    if (type === 'list') {
      const isVendor = name === 'vendor';
      const values = OPTIONS[options].map((value) => `<span data-nsit-picker-option="true" data-value="${escapeHtml(value)}">${isVendor ? vendorIconMarkup(value) : ''}${escapeHtml(value)}</span>`).join('');
      const prefix = isVendor ? `<span class="nsit-vendor-input-icon" data-nsit-vendor-icon>${vendorIconMarkup('')}</span>` : '';
      const preset = MACHINE_FIELD_DEFAULTS[name] ? ` value="${escapeHtml(MACHINE_FIELD_DEFAULTS[name])}"` : '';
      const input = `<span class="nsit-picker${isVendor ? ' nsit-vendor-picker' : ''}" data-picker-name="${safeName}">${prefix}<input name="${safeName}"${form}${preset}${hint}${required} data-nsit-picker-input="true" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false"><button type="button" class="nsit-picker-toggle" aria-label="选择${label}" aria-expanded="false"><i></i></button><span class="nsit-picker-menu">${values}</span></span>`;
      const labelMarkup = isVendor ? `<span class="nsit-vendor-label"><span>${fieldLabel(name, label)}</span>${machineCatalogTriggerMarkup()}</span>` : `<span>${fieldLabel(name, label)}</span>`;
      return `<label class="nsit-field nsit-field--${safeName}">${labelMarkup}${input}</label>`;
    }
    if (name === 'model') {
      return `<label class="nsit-field nsit-field--${safeName}"><span>${fieldLabel(name, label)}</span><span class="nsit-model-suggest"><input name="${safeName}"${form} type="${type}"${hint}${required} autocomplete="off"><span class="nsit-model-suggest-menu" data-nsit-model-suggest-menu></span></span></label>`;
    }
    const value = name === 'tradeDate' ? ` value="${today()}"` : '';
    const min = type === 'number' ? ' min="0" step="0.01"' : '';
    const wide = name === 'postTitle' ? ' nsit-field-wide' : '';
    const titleHint = name === 'postTitle' ? '<small class="nsit-title-hint">（自动规则生成，手动修改建议在最后，否则可能会被覆盖）</small>' : '';
    return `<label class="nsit-field${wide} nsit-field--${safeName}"><span>${fieldLabel(name, label)}${titleHint}</span><input name="${safeName}"${form} type="${type}"${value}${min}${hint}${required}></label>`;
  }

  function trafficInputMarkup(form, hint, required, safeName) {
    const values = OPTIONS.traffic.map((value) => `<span data-nsit-picker-option="true" data-value="${escapeHtml(value)}">${escapeHtml(value)}</span>`).join('');
    return `<div class="nsit-field nsit-field--${safeName} nsit-traffic-field"><span class="nsit-traffic-label"><span>流量</span><span class="nsit-traffic-label-actions"><span data-nsit-traffic-usage-tooltip title="剩余流量配置，请先配置流量"><button type="button" class="nsit-traffic-remaining-trigger" data-action="toggle-traffic-usage" data-nsit-remaining-traffic aria-label="配置剩余流量" disabled>剩余 ?</button></span></span></span><span class="nsit-picker" data-picker-name="traffic"><input name="traffic"${form}${hint}${required} data-nsit-picker-input="true" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false"><button type="button" class="nsit-picker-toggle" aria-label="选择流量" aria-expanded="false"><i></i></button><span class="nsit-picker-menu">${values}</span></span><input type="hidden" name="remainingTraffic"${form}><span class="nsit-traffic-usage-popover" data-nsit-traffic-usage-popover hidden><label>已使用 <input type="number" min="0" step="0.01" inputmode="decimal" data-nsit-traffic-used><em data-nsit-traffic-used-unit></em></label><span class="nsit-traffic-slider-row"><input type="range" min="0" step="1" data-nsit-traffic-used-slider><small data-nsit-traffic-maximum>—</small></span><span class="nsit-traffic-usage-presets" data-nsit-traffic-usage-presets></span></span></div>`;
  }

  function section(title, names, description = '', className = '') {
    const byName = new Map(fields.map((field) => [field[0], field]));
    return `<section class="nsit-section ${className}">${title ? `<h3>${title}</h3>` : ''}${description ? `<p>${description}</p>` : ''}<div class="nsit-grid">${names.map((name) => inputMarkup(byName.get(name))).join('')}</div></section>`;
  }

  function basicConfigMarkup() {
    const byName = new Map(fields.map((field) => [field[0], field]));
    const input = (name) => inputMarkup(byName.get(name));
    return `<section class="nsit-section nsit-basic"><div class="nsit-grid">${['vendor', 'model', 'cpu', 'memory', 'disk', 'bandwidth', 'traffic'].map(input).join('')}</div></section>`;
  }

  function transferTagsMarkup() {
    const groups = [
      ['transfer', ['原邮出', '改邮出']],
      ['identity', ['实名']],
      ['broker', ['包中介', '不包中介']],
      ['push', ['包 push', '不包 push']],
      ['payment', ['先机后款', '先款后机']],
      ['extras', ['支付宝口令红包', '无 PP 争议']],
    ];
    return `<section class="nsit-section nsit-transfer-tags"><div class="nsit-tag-list">${groups.flatMap(([group, labels]) => labels.map((label) => `<label class="nsit-tag nsit-tag--${group}"><input type="checkbox" name="transferTags" value="${label}" data-tag-group="${group}"><span>${label}</span></label>`)).join('')}<span data-nsit-personal-tags></span></div></section>`;
  }

  function reportsAndRemarksMarkup() {
    const byName = new Map(fields.map((field) => [field[0], field]));
    return `<section class="nsit-section nsit-report-remarks"><div class="nsit-report-fields">${['nqUrl', 'tqUrl'].map((name) => inputMarkup(byName.get(name), 'nsit-form')).join('')}</div>${inputMarkup(byName.get('remarks'), 'nsit-form')}</section>`;
  }

  function contactAndPostRemarksMarkup() {
    const tgContact = fields.find(([name]) => name === 'tgContact');
    const postRemarks = fields.find(([name]) => name === 'postRemarks');
    return `<section class="nsit-section nsit-contact-post-remarks">${inputMarkup(tgContact, 'nsit-form')}${inputMarkup(postRemarks, 'nsit-form')}</section>`;
  }

  function valueCardMarkup() {
    const fieldsByName = new Map(fields.map((field) => [field[0], field]));
    const control = (name) => inputMarkup(fieldsByName.get(name), 'nsit-form');
    const currencies = fieldsByName.get('currency')[4].map((value) => `<span data-nsit-picker-option="true" data-value="${escapeHtml(value)}">${escapeHtml(value)}</span>`).join('');
    const amountControl = `<label class="nsit-field nsit-field--renewalAmount"><span>续费金额 <small data-nsit-amount-cny>≈ ¥ ?</small></span><span class="nsit-amount-input"><span class="nsit-picker nsit-currency-picker" data-picker-name="currency"><input name="currency" form="nsit-form" value="USD 美元" required readonly aria-label="币种" data-nsit-picker-input="true" role="combobox" aria-autocomplete="none" aria-expanded="false"><button type="button" class="nsit-picker-toggle" aria-label="选择币种" aria-expanded="false"><i></i></button><span class="nsit-picker-menu">${currencies}</span></span><input name="renewalAmount" form="nsit-form" type="number" min="0" step="0.01" placeholder="0.00" required></span></label>`;
    return `<div class="nsit-value-card"><div class="nsit-value-inputs nsit-value-row-one">${['renewalCycle', 'expiryDate', 'tradeDate'].map(control).join('')}</div><div class="nsit-value-inputs nsit-value-row-two">${amountControl}${control('askingPremium')}${control('askingPrice')}</div><div class="nsit-value-heading"><span>${remainingValueIcon()}剩余价值</span><span class="nsit-rate-value"><span>${exchangeRateIcon()}实时汇率：</span><strong data-nsit-rate>选择币种后加载</strong><button type="button" data-action="refresh-rate" title="刷新今日汇率">↻</button></span><span class="nsit-value-stats"><strong data-days>剩余 ? 天</strong><strong data-cycles>剩余周期 ?</strong><i class="nsit-title-progress" hidden><i data-progress></i></i></span></div><div class="nsit-value-result"><div><div class="nsit-value" data-nsit-value-output><small>¥</small>0.00</div></div><div class="nsit-price-preview" data-nsit-price-preview>填写预出价格后显示价格预览</div></div></div>`;
  }

  function machineTabsMarkup() {
    return '<aside class="nsit-machine-tabs" data-nsit-machine-tabs></aside>';
  }

  function calcCurrencyPickerMarkup(name, value) {
    return `<span class="nsit-picker nsit-currency-picker" data-picker-name="${name}"><input name="${name}" value="${escapeHtml(value)}" readonly aria-label="币种" data-nsit-picker-input="true" role="combobox" aria-autocomplete="none" aria-expanded="false"><button type="button" class="nsit-picker-toggle" aria-label="选择币种" aria-expanded="false"><i></i></button><span class="nsit-picker-menu">${calcCurrencyOptions()}</span></span>`;
  }

  function calcCyclePickerMarkup(name, value = '') {
    const cycles = OPTIONS.renewalCycle.map((option) => `<span data-nsit-picker-option="true" data-value="${escapeHtml(option)}">${escapeHtml(option)}</span>`).join('');
    return `<span class="nsit-picker" data-picker-name="${name}"><input name="${name}" value="${escapeHtml(value)}" placeholder="输入或选择" autocomplete="off" aria-label="周期" data-nsit-picker-input="true" role="combobox" aria-autocomplete="list" aria-expanded="false"><button type="button" class="nsit-picker-toggle" aria-label="选择周期" aria-expanded="false"><i></i></button><span class="nsit-picker-menu">${cycles}</span></span>`;
  }

  // 对照表默认给出的几个常用币种，第一行人民币、默认填 100；每行币种都能改，也能加行、删行。
  const CALC_TARGET_DEFAULTS = ['CNY 人民币', 'USD 美元', 'EUR 欧元', 'CAD 加拿大元', 'HKD 港元'];
  const CALC_DEFAULT_AMOUNT = '100';
  const CALC_DEFAULT_CYCLE = '月付';

  function calcCurrencyOptions() {
    return Object.keys(CALC_CURRENCIES).map((label) => `<span data-nsit-picker-option="true" data-value="${escapeHtml(label)}">${escapeHtml(label)}</span>`).join('');
  }

  // 对照表的一行：行首删除按钮 + 币种 + 金额 + 该行实时汇率，四者同一行。
  // 第一行是默认的人民币基准行，不给删除按钮，只留一格占位保持各列对齐。
  function calcRemoveIcon() {
    return '<svg viewBox="0 0 1024 1024" aria-hidden="true"><path d="M509.862 80.856c-247.424 0-448 200.576-448 448s200.576 448 448 448c247.423 0 447.999-200.576 447.999-448s-200.576-448-447.999-448z m274.357 722.358c-35.652 35.652-77.153 63.637-123.349 83.176-47.795 20.217-98.602 30.467-151.008 30.467s-103.213-10.25-151.009-30.467c-46.195-19.539-87.696-47.523-123.349-83.176s-63.637-77.152-83.176-123.349c-20.217-47.796-30.467-98.603-30.467-151.009s10.25-103.213 30.467-151.009c19.539-46.196 47.523-87.696 83.176-123.349s77.153-63.637 123.349-83.176c47.796-20.217 98.603-30.467 151.009-30.467s103.213 10.25 151.008 30.467c46.195 19.539 87.696 47.523 123.349 83.176 35.653 35.652 63.638 77.152 83.177 123.349 20.215 47.796 30.466 98.603 30.466 151.009s-10.251 103.213-30.466 151.009c-19.54 46.197-47.524 87.697-83.177 123.349z"/><path d="M714.29 498.856H305.433c-16.568 0-30 13.432-30 30s13.432 30 30 30H714.29c16.568 0 30-13.432 30-30s-13.432-30-30-30z"/></svg>';
  }

  function calcTargetRowMarkup(currency, { removable = true, amount = '' } = {}) {
    const remove = removable
      ? `<button type="button" class="nsit-calc-rate-remove" data-action="remove-calc-currency" aria-label="移除该币种" title="移除">${calcRemoveIcon()}</button>`
      : '<span class="nsit-calc-rate-gap" aria-hidden="true"></span>';
    return `<div class="nsit-calc-rate-row">${remove}<span class="nsit-picker nsit-currency-picker" data-picker-name="calcTargetCurrency"><input value="${escapeHtml(currency)}" readonly aria-label="币种" data-nsit-picker-input="true" data-nsit-calc-target-input="true" role="combobox" aria-autocomplete="none" aria-expanded="false"><button type="button" class="nsit-picker-toggle" aria-label="选择币种" aria-expanded="false"><i></i></button><span class="nsit-picker-menu">${calcCurrencyOptions()}</span></span><input class="nsit-calc-rate-amount" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" aria-label="金额" data-nsit-calc-amount${amount ? ` value="${escapeHtml(amount)}"` : ''}><small class="nsit-calc-rate-line" data-nsit-calc-rate-line></small></div>`;
  }

  // 功能开关沿用「个性化设置」那套弹窗外壳（同一组类名与样式），只额外放一列开关。
  function featureFlagDialogMarkup() {
    const items = FEATURE_FLAGS.map(([key, label, description]) => `<label class="nsit-flag-item"><input type="checkbox" data-nsit-flag="${key}"><span><b>${escapeHtml(label)}</b><small>${escapeHtml(description)}</small></span></label>`).join('');
    return `<div class="nsit-personalization-modal nsit-flag-modal" aria-hidden="true"><section class="nsit-personalization-dialog" role="dialog" aria-modal="true" aria-label="功能开关"><header class="nsit-personalization-head"><div><h3>功能开关</h3>${starNoteMarkup()}</div><button type="button" class="nsit-close" data-action="close-flags" aria-label="关闭功能开关">×</button></header><div data-nsit-flag-body><div class="nsit-personalization-form"><div class="nsit-personalization-content"><section><div class="nsit-setting-label"><h4>显示哪些功能</h4></div><div class="nsit-flag-list">${items}</div></section></div><footer><button type="button" data-action="reset-flags">全部开启</button><button type="button" class="nsit-primary" data-action="close-flags">完成</button></footer></div></div></section></div>`;
  }

  function featureFlagStyles() {
    // 统一弹窗是固定 720px 高，开关只有几行，会留一大片空白；这里让它按内容自适应
    // （只覆盖这一个弹窗；flex 基线改成 auto，否则链式 flex:1 1 0 在 auto 高度里会塌成 0）。
    return `#${APP_ID} .nsit-flag-modal .nsit-personalization-dialog{height:auto}#${APP_ID} .nsit-flag-modal [data-nsit-flag-body],#${APP_ID} .nsit-flag-modal .nsit-personalization-form,#${APP_ID} .nsit-flag-modal .nsit-personalization-content{flex:1 1 auto}#${APP_ID} [data-nsit-flag-body]{display:flex;min-height:0;overflow:hidden}#${APP_ID} .nsit-flag-modal .nsit-personalization-head small.nsit-star-note{font-size:14px}#${APP_ID} .nsit-flag-list{display:grid;gap:2px}#${APP_ID} .nsit-flag-item{display:flex;align-items:flex-start;gap:9px;padding:7px 0;cursor:pointer}#${APP_ID} .nsit-flag-item+.nsit-flag-item{border-top:1px solid var(--nsit-line-soft)}#${APP_ID} .nsit-flag-item input{flex:none;width:16px;height:16px;margin:2px 0 0;accent-color:var(--nsit-accent)}#${APP_ID} .nsit-flag-item>span{display:grid;gap:2px;min-width:0}#${APP_ID} .nsit-flag-item b{color:var(--nsit-ink);font-size:14px;font-weight:600}#${APP_ID} .nsit-flag-item small{color:var(--nsit-muted);font-size:12px}#${APP_ID}.nsit-flag-open .nsit-flag-modal{display:grid;place-items:center}`;
  }

  function calcModalMarkup() {
    const cycle = `<label class="nsit-field nsit-field--calcRenewalCycle"><span>续费周期</span>${calcCyclePickerMarkup('calcRenewalCycle', CALC_DEFAULT_CYCLE)}</label>`;
    return `
      <div class="nsit-calc-modal" aria-hidden="true">
        <section class="nsit-calc-dialog" role="dialog" aria-modal="true" aria-label="价值计算">
          <header class="nsit-calc-head">
            <div class="nsit-calc-head-copy"><h3>价值计算</h3>${starNoteMarkup()}</div>
            <button type="button" class="nsit-close" data-action="close-calc" aria-label="关闭价值计算">×</button>
          </header>
          <div class="nsit-calc-body">
            <section class="nsit-calc-panel" data-nsit-calc-panel="remaining">
              <div class="nsit-calc-panel-head"><h4>剩余价值</h4><button type="button" class="nsit-calc-convert-toggle nsit-calc-convert-entry" data-action="toggle-calc-convert" aria-expanded="false">汇率计算<i class="nsit-calc-chevron" aria-hidden="true"></i></button></div>
              <div class="nsit-value-card nsit-calc-value-card">
                <div class="nsit-value-inputs nsit-value-row-one">${cycle}<label class="nsit-field"><span>到期日期</span><input name="calcExpiryDate" type="date"></label><label class="nsit-field"><span>交易日期</span><input name="calcTradeDate" type="date" value="${today()}"></label></div>
                <div class="nsit-value-inputs nsit-value-row-two"><label class="nsit-field nsit-field--renewalAmount"><span>续费金额</span><span class="nsit-amount-input">${calcCurrencyPickerMarkup('calcCurrency', 'USD 美元')}<input name="calcRenewalAmount" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00"></span></label><label class="nsit-field nsit-field--askingPremium"><span>预出溢价（人民币）</span><input name="calcAskingPremium" type="number" min="0" step="0.01" inputmode="decimal" placeholder="请输入溢价"></label><label class="nsit-field nsit-field--askingPrice"><span>预出总价（人民币）</span><input name="calcAskingPrice" type="number" min="0" step="0.01" inputmode="decimal" placeholder="一口价"></label></div>
                <div class="nsit-value-heading"><span>${remainingValueIcon()}剩余价值</span><span class="nsit-rate-value"><span>${exchangeRateIcon()}</span><strong data-nsit-calc-remaining-rate>汇率加载中…</strong><button type="button" data-action="refresh-calc-rate" title="刷新今日汇率">↻</button></span><span class="nsit-value-stats"><strong data-nsit-calc-remaining-days>剩余 ? 天</strong><strong data-nsit-calc-remaining-cycles>剩余周期 ?</strong><i class="nsit-calc-progress" hidden><i data-nsit-calc-remaining-progress></i></i></span></div>
                <div class="nsit-value-result"><div class="nsit-value"><small>¥</small><span data-nsit-calc-remaining-amount>0.00</span></div><div class="nsit-price-preview" data-nsit-calc-price-preview>预出价格可留空</div></div>
                <div class="nsit-value-inputs nsit-calc-payback-fields"><label class="nsit-field nsit-field--calcPaybackPrice"><span>回本计算</span><span class="nsit-amount-input">${calcCurrencyPickerMarkup('calcPaybackCurrency', 'CNY 人民币')}<input name="calcPaybackPrice" type="number" min="0" step="0.01" inputmode="decimal" placeholder="默认取续费价格"></span></label><label class="nsit-field nsit-field--calcPaybackCycle"><span>周期</span>${calcCyclePickerMarkup('calcPaybackCycle')}</label></div>
                <div class="nsit-calc-payback-result" data-nsit-calc-payback-result><small data-nsit-calc-payback-detail>回本计算默认为续费价格</small><b data-nsit-calc-payback-verdict>—</b></div>
              </div>
              <div class="nsit-calc-insert" data-nsit-calc-remaining-insert>—</div>
            </section>
            <section class="nsit-calc-panel" data-nsit-calc-panel="convert">
              <div class="nsit-calc-panel-head"><button type="button" class="nsit-calc-convert-toggle" data-action="toggle-calc-convert" aria-expanded="false"><span>汇率计算</span><i class="nsit-calc-chevron" aria-hidden="true"></i></button><button type="button" data-action="refresh-calc-rate" title="刷新今日汇率" aria-label="刷新今日汇率">↻</button></div>
              <div class="nsit-calc-convert-body" data-nsit-calc-convert-body>
                <p class="nsit-calc-hint">在任意一行填金额，其他币种按这一行换算。</p>
                <div class="nsit-calc-rates" data-nsit-calc-rates>${CALC_TARGET_DEFAULTS.map((currency, index) => calcTargetRowMarkup(currency, { removable: index > 0, amount: index === 0 ? CALC_DEFAULT_AMOUNT : '' })).join('')}</div>
                <button type="button" class="nsit-calc-add" data-action="add-calc-currency">＋ 添加币种</button>
                <div class="nsit-calc-insert" data-nsit-calc-convert-insert>—</div>
              </div>
            </section>
          </div>
          <footer class="nsit-calc-foot"><div class="nsit-calc-foot-cell"><label class="nsit-card-toggle"><input type="checkbox" name="calcGenerateCard" checked>回填图片</label><button type="button" class="nsit-primary" data-action="fill-calc-remaining" disabled>回填剩余价值</button></div><div class="nsit-calc-foot-cell"><button type="button" class="nsit-primary" data-action="fill-calc-convert" disabled>回填对照表</button></div><div class="nsit-calc-status" data-nsit-calc-status role="status"></div></footer>
          <div class="nsit-generation-loading nsit-calc-loading" aria-hidden="true"><div class="nsit-generation-loading-content" role="status" aria-live="polite"><i class="nsit-generation-spinner" aria-hidden="true"></i><span>正在生成，请稍候…</span></div></div>
        </section>
      </div>`;
  }

  function inlineMachineCatalogMarkup() {
    return `<aside class="nsit-inline-catalog" aria-label="共享机器配置"><header class="nsit-inline-catalog-head"><h3>机器配置库</h3><button type="button" class="nsit-close nsit-inline-catalog-close" data-action="close-inline-machine-catalog" aria-label="收起机器配置库">×</button></header><label class="nsit-inline-catalog-search"><input type="search" data-nsit-inline-catalog-search placeholder="搜索厂商或型号" autocomplete="off" aria-label="搜索机器配置"></label><div class="nsit-inline-catalog-results" data-nsit-inline-catalog-results><p class="nsit-catalog-empty">正在加载机器配置…</p></div></aside>`;
  }

  function buyMachineCatalogMarkup() {
    return `<aside class="nsit-buy-catalog" aria-label="机器列表"><label><input type="search" data-nsit-buy-catalog-search placeholder="请输入搜索机器" autocomplete="off" aria-label="搜索机器配置"></label><div data-nsit-buy-catalog-results><p class="nsit-catalog-empty">正在加载机器配置…</p></div></aside>`;
  }

  function buyRenewalFieldsMarkup() {
    const cycles = OPTIONS.renewalCycle.map((value) => `<span data-nsit-picker-option="true" data-value="${escapeHtml(value)}">${escapeHtml(value)}</span>`).join('');
    const currencies = Object.keys(CURRENCY_CODES).map((value) => `<span data-nsit-picker-option="true" data-value="${escapeHtml(value)}">${escapeHtml(value)}</span>`).join('');
    return `<section class="nsit-section"><div class="nsit-grid nsit-buy-grid"><label class="nsit-field"><span>续费周期</span><span class="nsit-picker" data-picker-name="buyRenewalCycle"><input name="buyRenewalCycle" value="" placeholder="输入或选择" autocomplete="off" aria-label="续费周期" data-nsit-picker-input="true" role="combobox" aria-autocomplete="list" aria-expanded="false"><button type="button" class="nsit-picker-toggle" aria-label="选择续费周期" aria-expanded="false"><i></i></button><span class="nsit-picker-menu">${cycles}</span></span></label><label class="nsit-field"><span>续费金额</span><span class="nsit-amount-input"><span class="nsit-picker nsit-currency-picker" data-picker-name="buyRenewalCurrency"><input name="buyRenewalCurrency" value="USD 美元" readonly aria-label="币种" data-nsit-picker-input="true" role="combobox" aria-autocomplete="none" aria-expanded="false"><button type="button" class="nsit-picker-toggle" aria-label="选择币种" aria-expanded="false"><i></i></button><span class="nsit-picker-menu">${currencies}</span></span><input name="buyRenewalAmount" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00"></span></label></div></section>`;
  }

  function buyBasicConfigMarkup() {
    const picker = (name, label, placeholder, optionKey) => {
      const isVendor = name === 'buyVendor';
      const options = OPTIONS[optionKey].map((value) => `<span data-nsit-picker-option="true" data-value="${escapeHtml(value)}">${isVendor ? vendorIconMarkup(value) : ''}${escapeHtml(value)}</span>`).join('');
      const prefix = isVendor ? `<span class="nsit-vendor-input-icon" data-nsit-vendor-icon>${vendorIconMarkup('')}</span>` : '';
      return `<label class="nsit-field"><span>${label}</span><span class="nsit-picker${isVendor ? ' nsit-vendor-picker' : ''}" data-picker-name="${name}">${prefix}<input name="${name}" placeholder="${placeholder}" autocomplete="off" data-nsit-picker-input="true" role="combobox" aria-autocomplete="list" aria-expanded="false"><button type="button" class="nsit-picker-toggle" aria-label="选择${label}" aria-expanded="false"><i></i></button><span class="nsit-picker-menu">${options}</span></span></label>`;
    };
    const model = '<label class="nsit-field"><span>型号</span><span class="nsit-model-suggest nsit-buy-model-suggest"><input name="buyModel" placeholder="请输入并查询" autocomplete="off"><span class="nsit-model-suggest-menu" data-nsit-buy-model-suggest-menu></span></span></label>';
    return `<section class="nsit-section"><div class="nsit-grid nsit-buy-grid">${picker('buyVendor', '厂商', '输入或选择厂商', 'vendors')}${model}</div><div class="nsit-buy-spec-grid">${picker('buyCpu', 'CPU', '输入或选择', 'cpu')}${picker('buyMemory', '内存', '输入或选择', 'memory')}${picker('buyDisk', '硬盘', '输入或选择', 'disk')}${picker('buyBandwidth', '带宽', '输入或选择', 'bandwidth')}${picker('buyTraffic', '流量', '输入或选择', 'traffic')}</div></section>`;
  }

  function buyTemplateMarkup() {
    const priceMode = [
      ['remainingValue', '剩余价值收', ''], ['discount', '剩余价值', '折数'], ['premium', '剩余价值 +', '金额'], ['total', '总价', '金额'], ['remainingValueMinus', '剩余价值 −', '金额'], ['offer', '带价聊', ''],
    ].map(([value, label, placeholder], index) => `<label class="nsit-buy-price-option"><input type="radio" name="buyPriceMode" value="${value}" tabindex="0"${index === 0 ? ' checked' : ''}><span>${label}</span>${placeholder ? `<input type="text" name="buyPriceValue-${value}" inputmode="decimal" placeholder="${placeholder}" aria-label="${label}${placeholder}">` : ''}<em>${value === 'discount' ? '折收' : value === 'remainingValue' || value === 'offer' ? '' : '收'}</em></label>`).join('');
    const tags = BUY_PRESET_TAGS.map((label) => `<label class="nsit-tag nsit-tag--${BUY_TAG_GROUPS[label]}"><input type="checkbox" name="buyTags" value="${label}" data-buy-tag-group="${BUY_TAG_GROUPS[label]}"><span>${label}</span></label>`).join('');
    return `
      <div class="nsit-buy-modal" aria-hidden="true">
        <section class="nsit-buy-shell" role="dialog" aria-modal="true" aria-label="收鸡帖模板">
          <header class="nsit-head"><div class="nsit-head-copy"><h2>收鸡</h2>${starNoteMarkup()}</div><div><button type="button" class="nsit-personalization-trigger" data-action="open-buy-personalization">${personalizationIconMarkup()}<span>个性化设置</span></button><i class="nsit-head-divider" aria-hidden="true"></i><button type="button" class="nsit-close" data-action="close-buy" aria-label="关闭收鸡表单" title="关闭">×</button></div></header>
          <div class="nsit-buy-body">${buyMachineCatalogMarkup()}<form id="nsit-buy-form" class="nsit-buy-form" novalidate><main class="nsit-buy-main">
            ${buyBasicConfigMarkup()}
            ${buyRenewalFieldsMarkup()}<section class="nsit-section"><div class="nsit-field nsit-buy-price"><span>收购方式</span><div class="nsit-buy-price-options" role="radiogroup" aria-label="收购方式">${priceMode}</div></div></section>
            <section class="nsit-section"><label class="nsit-field"><span>帖子标题</span><input name="buyPostTitle" placeholder="自动生成，也可手动修改"></label></section>
          </main><aside class="nsit-buy-side">
            <section class="nsit-section"><div class="nsit-grid nsit-buy-contact-grid"><label class="nsit-field"><span>TG 联系</span><input name="buyTgContact" placeholder="@username 或 https://t.me/..."></label><label class="nsit-field nsit-buy-tags-field"><span>标签</span><span class="nsit-tag-list nsit-buy-tags">${tags}<span data-nsit-buy-personal-tags></span></span></label><label class="nsit-field"><span>备注</span><textarea name="buyPostRemarks" rows="2" placeholder="补充说明（可选）"></textarea></label></div></section>
          </aside></form></div>
          <footer class="nsit-action-dock"><div class="nsit-actions"><button type="button" class="nsit-primary" data-action="fill-buy">生成收鸡帖</button><button type="button" data-action="clear-buy">清空表单</button></div><div class="nsit-status" data-nsit-buy-status role="status"></div></footer>
        </section>
      </div>`;
  }

  let baseStylesInjected = false;

  function injectStyles(styles) {
    GM_addStyle(styles);
  }

  /* token 与跨页面共用的基础规则：必须最先注入，页面样式块才能正常覆盖它。 */
  function injectBaseStyles() {
    if (baseStylesInjected) return;
    baseStylesInjected = true;
    GM_addStyle(`
        /* 主题 token。浅色值是默认值，body.dark-layout 覆盖为深色
           （NodeSeek 的主题开关就是给 body 加 dark-layout 类）。
           抽奖弹窗、帖子过滤面板、交易状态按钮等节点挂在 body 下、不在 #nsit-app 内，
           所以 token 必须定义在 :root。
           不要再写 #nsit-app{--nsit-*} 定义默认值：#nsit-app 优先级 (1,0,0) 高于
           body.dark-layout (0,1,1)，会把深色值盖回浅色。 */
        :root{
        --nsit-accent:#d9961c;
        --nsit-accent-hover:#b87500;
        --nsit-accent-hover-2:#b97c12;
        --nsit-accent-hover-3:#c98a12;
        --nsit-accent-ink:#875800;
        --nsit-accent-ink-2:#8b5c00;
        --nsit-accent-ink-3:#885700;
        --nsit-accent-ink-4:#a56b00;
        --nsit-accent-ink-5:#8b641e;
        --nsit-accent-line:#f0d49c;
        --nsit-accent-line-2:#f0cf8a;
        --nsit-accent-ring:rgba(217,150,28,.14);
        --nsit-accent-ring-2:rgba(217,150,28,.18);
        --nsit-accent-ring-3:rgba(139,100,30,.18);
        --nsit-accent-soft:#fff8ea;
        --nsit-accent-soft-2:#fff8e9;
        --nsit-badge-red:#f01212;
        --nsit-chip:#edf2f8;
        --nsit-chip-active-ink:#6d4900;
        --nsit-chip-active-soft:#f4c96c;
        --nsit-chip-info-ink:#3f6d9f;
        --nsit-chip-info-soft:#dce8f8;
        --nsit-custom-from:#eaf8ff;
        --nsit-custom-to:#fff4df;
        --nsit-danger:#c04444;
        --nsit-danger-deep:#a04e59;
        --nsit-danger-edge:#e0a5a5;
        --nsit-danger-ink:#b34b4b;
        --nsit-danger-ink-2:#b4515d;
        --nsit-danger-ink-3:#913945;
        --nsit-danger-line-2:#e9c3c7;
        --nsit-danger-line-3:#eec2c2;
        --nsit-danger-soft-2:#fff8f8;
        --nsit-danger-soft-3:#fff0f0;
        --nsit-dim:#62708a;
        --nsit-dim-2:#7b8798;
        --nsit-dim-3:#888;
        --nsit-faint:#8794aa;
        --nsit-fieldline:#b8c5d5;
        --nsit-fold-warn:#7e5c1d;
        --nsit-head-from:#f9fbff;
        --nsit-head-from-2:#f7faff;
        --nsit-hl-veil:rgba(0,0,0,0);
        --nsit-hover:rgba(127,142,164,.16);
        --nsit-hover-bg:#f0f3f8;
        --nsit-info:#3976bc;
        --nsit-info-ink:#316ab7;
        --nsit-info-ink-2:#245892;
        --nsit-info-line-2:#b7cef0;
        --nsit-info-line-3:#6d9bd2;
        --nsit-info-ring:rgba(57,118,188,.14);
        --nsit-info-ring-2:rgba(57,118,188,.12);
        --nsit-info-soft:#f2f7ff;
        --nsit-ink:#27334a;
        --nsit-ink-soft:#506078;
        --nsit-ink-soft-2:#40506a;
        --nsit-ink-soft-3:#52627c;
        --nsit-ink-soft-4:#39485f;
        --nsit-ink-soft-5:#33425a;
        --nsit-ink-soft-6:#394962;
        --nsit-input-line:#c9d2de;
        --nsit-inset:#f4f6fa;
        --nsit-knob-off:#aebacd;
        --nsit-line:#e5eaf1;
        --nsit-line-2:#e5e7eb;
        --nsit-line-soft:#eef2f7;
        --nsit-line-soft-2:#edf1f5;
        --nsit-line-soft-3:#e2e8f0;
        --nsit-line-soft-4:#e3e9f2;
        --nsit-line-strong:#d8e0eb;
        --nsit-line-strong-2:#b9c9df;
        --nsit-muted:#718096;
        --nsit-muted-2:#66758d;
        --nsit-notice-err-bg:#fff6f6;
        --nsit-notice-ok-bg:#f4fbf6;
        --nsit-notice-ok-line:#a9d8b8;
        --nsit-ok:#27834a;
        --nsit-ok-ink:#2c8a4e;
        --nsit-ok-line:#9ad6b1;
        --nsit-ok-soft:#effaf3;
        --nsit-ok-soft-2:rgba(239,250,243,.82);
        --nsit-on-accent:#fff;
        --nsit-on-info:#fff;
        --nsit-overlay-bg:rgba(255,255,255,.82);
        --nsit-pill-bg:rgba(39,51,74,.88);
        --nsit-pill-bg-2:#27334a;
        --nsit-pill-ink:#fff;
        --nsit-preview-bg:#f8fafc;
        --nsit-progress-from:#6fbc82;
        --nsit-progress-to:#239652;
        --nsit-progress-track:#def0e3;
        --nsit-raised:#f6f8fb;
        --nsit-registered-soft:#f5f8fc;
        --nsit-scrim:rgba(20,29,45,.46);
        --nsit-scrim-2:rgba(24,32,48,.42);
        --nsit-scrim-3:rgba(24,32,48,.28);
        --nsit-shadow:rgba(31,44,67,.24);
        --nsit-shadow-2:rgba(0,0,0,.24);
        --nsit-shadow-soft:rgba(31,44,67,.18);
        --nsit-shadow-soft-2:rgba(31,44,67,.16);
        --nsit-shadow-soft-3:rgba(31,44,67,.2);
        --nsit-shadow-soft-4:rgba(31,44,67,.08);
        --nsit-shadow-soft-5:rgba(29,40,65,.06);
        --nsit-shadow-soft-6:rgba(29,40,65,.05);
        --nsit-shadow-soft-7:rgba(29,40,65,.38);
        --nsit-shadow-soft-8:rgba(15,23,38,.28);
        --nsit-shadow-soft-9:rgba(15,23,38,.2);
        --nsit-site-ink:#333;
        --nsit-spinner:#e8eef6;
        --nsit-sunken:#fbfcfe;
        --nsit-surface:#fff;
        --nsit-surface-3:rgba(35,47,67,.76);
        --nsit-switch-knob:#fff;
        --nsit-switch-on:#41a76c;
        --nsit-tag-broker-ink:#187961;
        --nsit-tag-broker-line:#83d1bf;
        --nsit-tag-broker-soft:#f0fbf7;
        --nsit-tag-contact-ink:#c04444;
        --nsit-tag-contact-line:#efb0b0;
        --nsit-tag-contact-soft:#fff1f1;
        --nsit-tag-extras-ink:#ad3c61;
        --nsit-tag-extras-line:#ea9db4;
        --nsit-tag-extras-soft:#fff3f6;
        --nsit-tag-identity-ink:#7452ae;
        --nsit-tag-identity-line:#cbb7ee;
        --nsit-tag-identity-soft:#f8f3ff;
        --nsit-tag-payment-ink:#996009;
        --nsit-tag-payment-line:#e7ba74;
        --nsit-tag-payment-soft:#fff9ec;
        --nsit-tag-push-ink:#b35c20;
        --nsit-tag-push-line:#f2bd91;
        --nsit-tag-push-soft:#fff6ee;
        --nsit-tag-transfer-ink:#316ab7;
        --nsit-tag-transfer-line:#a9c6f5;
        --nsit-tag-transfer-soft:#f2f7ff;
        --nsit-warn:#e7ba74;
        --nsit-warn-ink:#8b6a2b;
        --nsit-warn-soft:#fff3da;}
        body.dark-layout{
        --nsit-accent:#e8ac3c;
        --nsit-accent-hover:#f5c76a;
        --nsit-accent-hover-2:#f5c76a;
        --nsit-accent-hover-3:#f5c76a;
        --nsit-accent-ink:#f0bd5f;
        --nsit-accent-ink-2:#f0bd5f;
        --nsit-accent-ink-3:#f0bd5f;
        --nsit-accent-ink-4:#f0bd5f;
        --nsit-accent-ink-5:#f0bd5f;
        --nsit-accent-line:#7a6431;
        --nsit-accent-line-2:#7a6431;
        --nsit-accent-ring:rgba(232,172,60,.22);
        --nsit-accent-ring-2:rgba(232,172,60,.22);
        --nsit-accent-ring-3:rgba(232,172,60,.22);
        --nsit-accent-soft:#4e422b;
        --nsit-accent-soft-2:#4e422b;
        --nsit-badge-red:#f01212;
        --nsit-chip:#373737;
        --nsit-chip-active-ink:#c5b699;
        --nsit-chip-active-soft:#322c21;
        --nsit-chip-info-ink:#b2c5d9;
        --nsit-chip-info-soft:#2b323a;
        --nsit-custom-from:#2b323a;
        --nsit-custom-to:#3d3529;
        --nsit-danger:#e88b8b;
        --nsit-danger-deep:#d4afb4;
        --nsit-danger-edge:#483e3e;
        --nsit-danger-ink:#ddb1b6;
        --nsit-danger-ink-2:#ddb1b6;
        --nsit-danger-ink-3:#ddb1b6;
        --nsit-danger-line-2:#6b4747;
        --nsit-danger-line-3:#6b4747;
        --nsit-danger-soft-2:#4a3636;
        --nsit-danger-soft-3:#4a3636;
        --nsit-dim:#a8a8b2;
        --nsit-dim-2:#a8a8b2;
        --nsit-dim-3:#a8a8b2;
        --nsit-faint:#8f8f98;
        --nsit-fieldline:#414346;
        --nsit-fold-warn:#e7ba74;
        --nsit-head-from:#2c2c2c;
        --nsit-head-from-2:#2c3138;
        --nsit-hl-veil:rgba(0,0,0,.88);
        --nsit-hover:rgba(255,255,255,.12);
        --nsit-hover-bg:#3a3a3a;
        --nsit-info:#7cb0e8;
        --nsit-info-ink:#8fbfef;
        --nsit-info-ink-2:#8fbfef;
        --nsit-info-line-2:#546a80;
        --nsit-info-line-3:#546a80;
        --nsit-info-ring:rgba(124,176,232,.22);
        --nsit-info-ring-2:rgba(124,176,232,.22);
        --nsit-info-soft:#38424e;
        --nsit-ink:#e8e8e8;
        --nsit-ink-soft:#c9c9c9;
        --nsit-ink-soft-2:#c9c9c9;
        --nsit-ink-soft-3:#c9c9c9;
        --nsit-ink-soft-4:#c9c9c9;
        --nsit-ink-soft-5:#c9c9c9;
        --nsit-ink-soft-6:#c9c9c9;
        --nsit-input-line:#444648;
        --nsit-inset:#2a2a2a;
        --nsit-knob-off:#5a5a5a;
        --nsit-line:#3d3d3d;
        --nsit-line-2:#3d3d3d;
        --nsit-line-soft:#333333;
        --nsit-line-soft-2:#333333;
        --nsit-line-soft-3:#333333;
        --nsit-line-soft-4:#333333;
        --nsit-line-strong:#4d4d4d;
        --nsit-line-strong-2:#4d4d4d;
        --nsit-muted:#a1a1aa;
        --nsit-muted-2:#a1a1aa;
        --nsit-notice-err-bg:#332a2a;
        --nsit-notice-ok-bg:#252e28;
        --nsit-notice-ok-line:#3e4741;
        --nsit-ok:#6fbc82;
        --nsit-ok-ink:#7ccb8f;
        --nsit-ok-line:#3c4640;
        --nsit-ok-soft:#26332b;
        --nsit-ok-soft-2:#26332b;
        --nsit-on-accent:#1f1204;
        --nsit-on-info:#16202c;
        --nsit-overlay-bg:rgba(39,39,39,.86);
        --nsit-pill-bg:#e8e8e8;
        --nsit-pill-bg-2:#e8e8e8;
        --nsit-pill-ink:#272727;
        --nsit-preview-bg:#2a2a2a;
        --nsit-progress-from:#6fbc82;
        --nsit-progress-to:#4ea46a;
        --nsit-progress-track:#2b3a30;
        --nsit-raised:#2f2f2f;
        --nsit-registered-soft:#2a2f36;
        --nsit-scrim:rgba(0,0,0,.58);
        --nsit-scrim-2:rgba(0,0,0,.58);
        --nsit-scrim-3:rgba(0,0,0,.58);
        --nsit-shadow:rgba(0,0,0,.6);
        --nsit-shadow-2:rgba(0,0,0,.6);
        --nsit-shadow-soft:rgba(0,0,0,.45);
        --nsit-shadow-soft-2:rgba(0,0,0,.45);
        --nsit-shadow-soft-3:rgba(0,0,0,.45);
        --nsit-shadow-soft-4:rgba(0,0,0,.45);
        --nsit-shadow-soft-5:rgba(0,0,0,.45);
        --nsit-shadow-soft-6:rgba(0,0,0,.45);
        --nsit-shadow-soft-7:rgba(0,0,0,.45);
        --nsit-shadow-soft-8:rgba(0,0,0,.45);
        --nsit-shadow-soft-9:rgba(0,0,0,.45);
        --nsit-site-ink:#c9c9c9;
        --nsit-spinner:#4a4a4a;
        --nsit-sunken:#232323;
        --nsit-surface:#272727;
        --nsit-surface-3:#2a2a2a;
        --nsit-switch-knob:#fff;
        --nsit-switch-on:#41a76c;
        --nsit-tag-broker-ink:#97c3b8;
        --nsit-tag-broker-line:#295e51;
        --nsit-tag-broker-soft:#253430;
        --nsit-tag-contact-ink:#e3abab;
        --nsit-tag-contact-line:#854141;
        --nsit-tag-contact-soft:#3f2c2c;
        --nsit-tag-extras-ink:#daa7b8;
        --nsit-tag-extras-line:#7b3c51;
        --nsit-tag-extras-soft:#3c2a30;
        --nsit-tag-identity-ink:#c0b1db;
        --nsit-tag-identity-line:#5b497b;
        --nsit-tag-identity-soft:#332e3d;
        --nsit-tag-payment-ink:#d1b790;
        --nsit-tag-payment-line:#705020;
        --nsit-tag-payment-soft:#393022;
        --nsit-tag-push-ink:#ddb69b;
        --nsit-tag-push-line:#7e4e2d;
        --nsit-tag-push-soft:#3d2f26;
        --nsit-tag-transfer-ink:#a2bcdf;
        --nsit-tag-transfer-line:#365680;
        --nsit-tag-transfer-soft:#29323e;
        --nsit-warn:#e7ba74;
        --nsit-warn-ink:#e7ba74;
        --nsit-warn-soft:#4a4029;;
        color-scheme:dark}
      /* 共享基础规则：这些类名在发帖页、列表页、帖子页都会用到，集中在这里，避免各页面样式块重复定义。
         裸类名不带 #nsit-app 前缀：抽奖/中奖弹窗、过滤面板挂在 body 下、不在 #nsit-app 内，带前缀就命中不到。
         nsit- 前缀是本脚本独占的，不会和站点样式冲突。 */
      .nsit-star-note{display:inline-flex;align-items:center;gap:3px;color:var(--nsit-muted);font-size:14px;white-space:nowrap}
      .nsit-star-note a{display:inline-flex;align-items:center;color:var(--nsit-accent-ink-5);text-decoration:none}
      .nsit-star-note a:hover{text-decoration:underline}
      .nsit-github-icon{width:14px;height:14px;fill:currentColor}
      /* 弹窗标题里的 star 行：选择器更具体，用于压过移动端的隐藏规则（窄屏下弹窗内仍显示） */
      .nsit-lucky-head .nsit-star-note{display:inline-flex;align-items:center;gap:3px;color:var(--nsit-muted);font-size:14px;white-space:nowrap}
      .nsit-lucky-head .nsit-star-note a{display:inline-flex;align-items:center;color:var(--nsit-accent-ink-5);text-decoration:none}
      .nsit-lucky-head .nsit-star-note a:hover{text-decoration:underline}
      .nsit-lucky-head .nsit-github-icon{width:14px;height:14px;fill:currentColor}
      /* 抽奖弹窗外壳：发帖页与列表页共用；尺寸差异由各自页面样式覆盖 */
      .nsit-lucky-modal{position:fixed;z-index:100000;inset:0;display:none;align-items:center;justify-content:center;padding:24px;background:var(--nsit-scrim-2)}
      .nsit-lucky-modal.is-open{display:flex}
      .nsit-lucky-dialog,.nsit-lucky-dialog *{box-sizing:border-box}
      .nsit-lucky-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;border-bottom:1px solid var(--nsit-line);background:linear-gradient(110deg,var(--nsit-head-from),var(--nsit-accent-soft))}
      .nsit-lucky-head h3{margin:0;font-size:16px}
      .nsit-lucky-head-copy{display:flex;align-items:baseline;gap:9px;min-width:0}
      .nsit-lucky-head-title{display:flex;align-items:baseline;gap:9px;min-width:0}
      /* 深色下 placeholder 的可读性：Chrome 的 placeholder 默认色固定为 #757575，
         既不跟随 input 的 color，也不受 color-scheme 影响；它落在深色底上只有约 3.2 的对比度。
         这里只在深色下显式覆盖（浅色保持浏览器默认值，零回归）。
         抽奖弹窗与过滤面板挂在 body 下、不在 #nsit-app 内，所以单独列出。 */
      body.dark-layout #nsit-app input::placeholder,body.dark-layout #nsit-app textarea::placeholder,body.dark-layout .nsit-lucky-dialog input::placeholder,body.dark-layout .nsit-post-filter-panel input::placeholder{color:var(--nsit-muted);opacity:1}
    `);
  }

  function editorSegmentMarkup(replyMode) {
    return `<span class="nsit-editor-segment"><button type="button" class="nsit-trigger" aria-haspopup="dialog">出🐔</button><button type="button" class="nsit-trigger nsit-buy-trigger" aria-haspopup="dialog">收🐔</button>${replyMode ? '<button type="button" class="nsit-trigger nsit-calc-trigger" aria-haspopup="dialog">价值计算</button>' : ''}</span>`;
  }

  function adminCallMarkup() {
    return `<span class="nsit-admin-call" data-nsit-admin-call><button type="button" class="nsit-trigger nsit-admin-call-trigger" data-nsit-admin-call-action="admin" aria-haspopup="menu">呼叫管理</button><span class="nsit-admin-call-menu" role="menu"><button type="button" role="menuitem" data-nsit-admin-call-action="minus">-10+1</button><button type="button" role="menuitem" data-nsit-admin-call-action="ai">发现 AI</button><button type="button" role="menuitem" data-nsit-admin-call-action="ad">广告未发推广</button><button type="button" role="menuitem" data-nsit-admin-call-action="trade">违规交易/拼车</button><button type="button" role="menuitem" data-nsit-admin-call-action="beg">赛博乞讨</button><button type="button" role="menuitem" data-nsit-admin-call-action="offtopic">建政/搬运</button><button type="button" role="menuitem" data-nsit-admin-call-action="sensitive">敏感信息发内版</button><button type="button" role="menuitem" data-nsit-admin-call-action="spam">恶意水贴</button></span></span>`;
  }

  function createApp({ replyMode = false, adminCall = false } = {}) {
    const app = document.createElement('aside');
    app.id = APP_ID;
    app.dataset.nsitVersion = VERSION;
    app.dataset.nsitReplyMode = String(replyMode);
    const styles = `
        #${APP_ID}{display:contents;box-sizing:border-box;margin:0;color:var(--nsit-ink);font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
        #${APP_ID} *{box-sizing:border-box}#${APP_ID} .nsit-shell{background:var(--nsit-surface);border:1px solid var(--nsit-line);border-radius:12px;box-shadow:0 8px 24px var(--nsit-shadow-soft-5);overflow:hidden}#${APP_ID} .nsit-generation-loading{position:absolute;z-index:100;inset:0;display:none;place-items:center;background:var(--nsit-overlay-bg);backdrop-filter:blur(2px)}#${APP_ID}.nsit-generating .nsit-generation-loading{display:grid}#${APP_ID} .nsit-generation-loading-content{display:grid;justify-items:center;gap:10px;padding:18px 24px;border:1px solid var(--nsit-line-soft-3);border-radius:10px;background:var(--nsit-surface);box-shadow:0 10px 28px var(--nsit-shadow-soft-2);color:var(--nsit-ink-soft-6);font-weight:600}#${APP_ID} .nsit-generation-spinner{width:28px;height:28px;border:3px solid var(--nsit-spinner);border-top-color:var(--nsit-accent);border-radius:50%;animation:nsit-generation-spin .75s linear infinite}@keyframes nsit-generation-spin{to{transform:rotate(360deg)}}
        #${APP_ID} .nsit-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;border-bottom:1px solid var(--nsit-line);background:linear-gradient(110deg,var(--nsit-head-from),var(--nsit-accent-soft));flex:none}#${APP_ID} .nsit-head-copy{display:flex;align-items:baseline;gap:9px;min-width:0}/* star 提示行：出鸡/收鸡、抽奖配置、抽奖与中奖弹窗共用这一份定义。
   不带 #nsit-app 前缀：抽奖/中奖弹窗挂在 body 下、不在 #nsit-app 里，带前缀就命中不到。
   nsit- 前缀是本脚本独占的，裸类名不会和站点样式冲突。 */
        #${APP_ID} h2,#${APP_ID} h3{margin:0}#${APP_ID} h2{font-size:16px}#${APP_ID} h3{font-size:14px}#${APP_ID} p{color:var(--nsit-muted)}
        #${APP_ID} .nsit-body{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(260px,.85fr);flex:1;min-height:0;overflow:hidden}#${APP_ID} .nsit-form,#${APP_ID} .nsit-side{min-height:0;overflow-y:auto;overscroll-behavior:contain;box-shadow:inset 0 7px 9px -12px var(--nsit-shadow-soft-7)}#${APP_ID} .nsit-form{padding:4px 18px 18px}#${APP_ID} .nsit-side{padding:4px 18px 18px;border-left:1px solid var(--nsit-line);background:var(--nsit-sunken)}#${APP_ID} .nsit-machine-tabs{position:absolute;right:100%;top:52px;bottom:0;display:flex;flex-direction:column;align-items:flex-end;gap:7px;width:210px;padding:14px 0;overflow:visible}#${APP_ID} .nsit-machine-tab{display:flex;align-items:center;gap:7px;width:110px;min-height:34px;margin:0;padding:7px 9px;border:1px solid var(--nsit-line-strong);border-right:0;border-radius:7px 0 0 7px;background:var(--nsit-surface);color:var(--nsit-ink-soft);font:inherit;text-align:left;transition:width .18s ease,background .15s,border-color .15s;cursor:pointer;white-space:nowrap;overflow:hidden}#${APP_ID} .nsit-machine-tab:hover,#${APP_ID} .nsit-machine-tab.is-active{width:210px;border-color:var(--nsit-accent);background:var(--nsit-accent-soft);color:var(--nsit-accent-ink)}#${APP_ID} .nsit-machine-tab.is-active{font-weight:650}#${APP_ID} .nsit-machine-logo{position:relative;display:grid;place-items:center;flex:none;width:18px;height:18px;border-radius:5px;background:var(--nsit-chip);color:var(--nsit-ink-soft-3);font-size:11px;font-weight:700;overflow:hidden}#${APP_ID} .nsit-machine-logo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#fff}#${APP_ID} .nsit-machine-tab.is-active .nsit-machine-logo{background:var(--nsit-chip-active-soft);color:var(--nsit-chip-active-ink)}#${APP_ID} .nsit-machine-index{flex:none;color:var(--nsit-faint);font-size:11px}#${APP_ID} .nsit-machine-name{overflow:hidden;text-overflow:ellipsis}#${APP_ID} .nsit-machine-meta{display:none;margin-left:auto;font-size:12px;color:var(--nsit-muted)}#${APP_ID} .nsit-machine-tab:hover .nsit-machine-meta,#${APP_ID} .nsit-machine-tab.is-active .nsit-machine-meta{display:inline}#${APP_ID} .nsit-machine-add{border-style:dashed;background:var(--nsit-surface);color:var(--nsit-muted)}#${APP_ID} .nsit-machine-add:disabled{cursor:not-allowed;opacity:.45}#${APP_ID} .nsit-machine-add:not(:disabled):hover{border-color:var(--nsit-accent);background:var(--nsit-accent-soft);color:var(--nsit-accent-ink)}
#${APP_ID} .nsit-section{padding:14px 0;border-bottom:1px solid var(--nsit-line)}#${APP_ID} .nsit-section:last-child,#${APP_ID} .nsit-tg-contact{border-bottom:0}#${APP_ID} .nsit-section p{margin:3px 0 10px;font-size:14px}#${APP_ID} .nsit-basic .nsit-grid{grid-template-columns:repeat(10,minmax(0,1fr))}#${APP_ID} .nsit-basic .nsit-field--vendor,#${APP_ID} .nsit-basic .nsit-field--model{grid-column:span 5}#${APP_ID} .nsit-basic .nsit-field--cpu,#${APP_ID} .nsit-basic .nsit-field--memory,#${APP_ID} .nsit-basic .nsit-field--disk,#${APP_ID} .nsit-basic .nsit-field--bandwidth,#${APP_ID} .nsit-basic .nsit-field--traffic{grid-column:span 2}#${APP_ID} .nsit-title-divider{height:1px;margin:16px 0 0;background:var(--nsit-line)}#${APP_ID} .nsit-post-title{margin-top:0}#${APP_ID} .nsit-title-hint{margin-left:6px;color:var(--nsit-muted);font-size:12px;font-weight:400}
        #${APP_ID} .nsit-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px}#${APP_ID} .nsit-field{display:grid;gap:5px;min-width:0}#${APP_ID} .nsit-field span{font-size:14px;color:var(--nsit-ink-soft)}.nsit-field-wide{grid-column:1/-1}
        #${APP_ID} input,#${APP_ID} select,#${APP_ID} textarea{width:100%;min-width:0;border:1px solid var(--nsit-line-strong);border-radius:7px;background:var(--nsit-surface);color:var(--nsit-ink);padding:8px 9px;font:inherit;outline:none}#${APP_ID} textarea{resize:vertical}#${APP_ID} input:focus,#${APP_ID} select:focus,#${APP_ID} textarea:focus{border-color:var(--nsit-accent);box-shadow:0 0 0 3px var(--nsit-accent-ring)}#${APP_ID} .nsit-picker{position:relative;z-index:0;display:block;isolation:isolate}#${APP_ID} .nsit-picker input{padding-right:35px}#${APP_ID} .nsit-picker-toggle{position:absolute;z-index:1;top:50%;right:8px;display:grid;place-items:center;width:20px;height:20px;margin:0;padding:0;transform:translateY(-50%);border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;color:var(--nsit-ink-soft-3)}#${APP_ID} .nsit-picker-toggle i{display:block;width:18px;height:18px;background:center/18px 18px no-repeat url("data:image/svg+xml,%3Csvg width='24' height='24' viewBox='0 0 48 48' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M36 18L24 30L12 18' stroke='%23333' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}#${APP_ID} .nsit-picker-toggle:hover{color:var(--nsit-ink)}#${APP_ID} .nsit-picker-menu{display:none;position:absolute;z-index:20;top:calc(100% + 5px);left:0;width:100%;max-height:180px;overflow:auto;border:1px solid var(--nsit-line-strong);border-radius:8px;background:var(--nsit-surface);box-shadow:0 8px 18px var(--nsit-shadow-soft);padding:5px}#${APP_ID} .nsit-picker.is-open{z-index:30}#${APP_ID} .nsit-picker.is-open .nsit-picker-menu{display:grid;gap:2px}#${APP_ID} .nsit-picker-menu [data-nsit-picker-option]{display:block;width:100%;margin:0;border:0;border-radius:5px;background:transparent;padding:7px 9px;text-align:left;color:var(--nsit-ink-soft-5);font:inherit;cursor:pointer}#${APP_ID} .nsit-picker-menu [data-nsit-picker-option]:hover,#${APP_ID} .nsit-picker-menu [data-nsit-picker-option].is-active{background:var(--nsit-warn-soft);color:var(--nsit-accent-ink-3)}#${APP_ID} .nsit-picker-menu [data-nsit-picker-option][hidden]{display:none}#${APP_ID} .nsit-model-suggest{position:relative;z-index:0;display:block}#${APP_ID} .nsit-model-suggest-menu{display:none;position:absolute;z-index:40;top:calc(100% + 5px);left:0;width:100%;max-height:260px;overflow:auto;border:1px solid var(--nsit-line-strong);border-radius:8px;background:var(--nsit-surface);box-shadow:0 8px 18px var(--nsit-shadow-soft);padding:5px}#${APP_ID} .nsit-model-suggest.is-open{z-index:35}#${APP_ID} .nsit-model-suggest.is-open .nsit-model-suggest-menu{display:grid;gap:2px}#${APP_ID} .nsit-model-suggestion{display:grid;width:100%;grid-template-columns:minmax(0,1fr) auto;gap:5px 10px;margin:0;border:0;border-radius:6px;background:transparent;padding:8px 9px;color:var(--nsit-ink-soft-5);font:inherit;text-align:left;cursor:pointer}#${APP_ID} .nsit-model-suggestion:hover{background:var(--nsit-warn-soft);color:var(--nsit-accent-ink-3)}#${APP_ID} .nsit-model-suggestion strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#${APP_ID} .nsit-model-suggestion small{color:var(--nsit-muted);font-size:12px;white-space:nowrap}#${APP_ID} .nsit-model-suggestion span{grid-column:1/-1;color:var(--nsit-muted-2);font-size:12px;line-height:1.45}#${APP_ID} .nsit-model-suggest-empty{margin:0;padding:8px 9px;color:var(--nsit-muted);font-size:12px}#${APP_ID} .nsit-asking-price{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:12px}#${APP_ID} .nsit-asking-price .nsit-field{min-width:0}#${APP_ID} .nsit-price-preview{min-height:37px;border:1px solid var(--nsit-accent-line);border-radius:7px;background:var(--nsit-accent-soft-2);padding:8px 10px;color:var(--nsit-accent-ink-5);font-size:14px;line-height:19px;white-space:nowrap}#${APP_ID} .nsit-report-remarks{display:grid;grid-template-columns:1fr;gap:12px}#${APP_ID} .nsit-report-remarks .nsit-field{min-width:0}#${APP_ID} .nsit-report-remarks .nsit-field-wide{grid-column:auto}#${APP_ID} .nsit-report-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#${APP_ID} .nsit-tag-list{display:flex;flex-wrap:wrap;gap:8px}#${APP_ID} .nsit-tag{position:relative;cursor:pointer}#${APP_ID} .nsit-tag input{position:absolute;opacity:0;pointer-events:none}#${APP_ID} .nsit-tag span{display:block;border:1px solid var(--nsit-line-strong);border-radius:999px;background:var(--nsit-surface);padding:6px 11px;color:var(--nsit-ink-soft);font-size:14px;transition:.15s}#${APP_ID} .nsit-tag--transfer input:checked + span{border-color:var(--nsit-tag-transfer-line);background:var(--nsit-tag-transfer-soft);color:var(--nsit-tag-transfer-ink)}#${APP_ID} .nsit-tag--identity input:checked + span{border-color:var(--nsit-tag-identity-line);background:var(--nsit-tag-identity-soft);color:var(--nsit-tag-identity-ink)}#${APP_ID} .nsit-tag--brokerWalk input:checked + span,#${APP_ID} .nsit-tag--broker input:checked + span{border-color:var(--nsit-tag-broker-line);background:var(--nsit-tag-broker-soft);color:var(--nsit-tag-broker-ink)}#${APP_ID} .nsit-tag--push input:checked + span{border-color:var(--nsit-tag-push-line);background:var(--nsit-tag-push-soft);color:var(--nsit-tag-push-ink)}#${APP_ID} .nsit-tag--payment input:checked + span{border-color:var(--nsit-tag-payment-line);background:var(--nsit-tag-payment-soft);color:var(--nsit-tag-payment-ink)}#${APP_ID} .nsit-tag--extras input:checked + span{border-color:var(--nsit-tag-extras-line);background:var(--nsit-tag-extras-soft);color:var(--nsit-tag-extras-ink)}#${APP_ID} .nsit-tag input:checked + span{box-shadow:inset 0 0 0 1px currentColor;font-weight:650;filter:saturate(1.25)}#${APP_ID} .nsit-tag:hover span{transform:translateY(-1px)}
        #${APP_ID} .nsit-value-card{margin:14px 0;border:1px solid var(--nsit-accent-line-2);border-radius:12px;background:linear-gradient(145deg,var(--nsit-surface),var(--nsit-accent-soft-2));padding:14px}#${APP_ID} .nsit-value-inputs{display:grid;gap:8px;margin-bottom:8px}#${APP_ID} .nsit-value-row-one,#${APP_ID} .nsit-value-row-two{grid-template-columns:repeat(3,minmax(0,1fr))}#${APP_ID} .nsit-value-row-two{padding-bottom:8px;border-bottom:1px solid var(--nsit-line)}#${APP_ID} .nsit-value-inputs .nsit-field{gap:3px}#${APP_ID} .nsit-value-inputs .nsit-field span{font-size:14px;color:var(--nsit-ink-soft)}#${APP_ID} .nsit-value-inputs .nsit-field--askingPrice > span{color:var(--nsit-ok)}#${APP_ID} .nsit-value-inputs .nsit-field--askingPremium > span{color:var(--nsit-danger)}#${APP_ID} .nsit-value-inputs input,#${APP_ID} .nsit-value-inputs select{padding:6px 7px;font-size:14px}#${APP_ID} .nsit-amount-input{display:flex;min-width:0}#${APP_ID} .nsit-amount-input .nsit-currency-picker{width:112px;flex:none}#${APP_ID} .nsit-amount-input .nsit-currency-picker input{margin:0;border-radius:7px 0 0 7px;cursor:pointer}#${APP_ID} .nsit-currency-picker .nsit-picker-menu{width:max-content;min-width:100%}#${APP_ID} .nsit-currency-picker .nsit-picker-menu [data-nsit-picker-option]{white-space:nowrap}#${APP_ID} .nsit-amount-input > input{margin-left:-1px;border-radius:0 7px 7px 0}#${APP_ID} .nsit-value-inputs .nsit-picker input{padding-right:30px}#${APP_ID} .nsit-value-inputs .nsit-picker-toggle{right:5px;width:18px;height:18px}#${APP_ID} .nsit-value-inputs .nsit-picker-toggle i{width:15px;height:15px;background-size:15px 15px}#${APP_ID} .nsit-rate-value{display:flex;align-items:center;min-width:0;gap:4px;white-space:nowrap}#${APP_ID} .nsit-value-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:14px;color:var(--nsit-warn-ink);font-weight:600}#${APP_ID} .nsit-value-heading>.nsit-rate-value{margin-right:auto;color:var(--nsit-ok-ink);font-weight:400}#${APP_ID} .nsit-value-heading>.nsit-rate-value strong{min-width:0;overflow:hidden;color:inherit;font-size:14px;font-weight:650;text-overflow:ellipsis}#${APP_ID} .nsit-value-heading>.nsit-rate-value button{width:auto;height:auto;margin:0;padding:0;border:0;background:transparent;color:inherit;font-size:16px;line-height:1;cursor:pointer}#${APP_ID} .nsit-value-stats{display:flex;align-items:center;justify-content:flex-end;gap:10px;min-width:0;white-space:nowrap}#${APP_ID} .nsit-value-heading strong{color:var(--nsit-accent-ink-5);font-size:14px}#${APP_ID} .nsit-title-progress{display:block;width:62px;height:6px;overflow:hidden;border-radius:999px;background:var(--nsit-progress-track)}.nsit-title-progress i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--nsit-progress-from),var(--nsit-progress-to));transition:width .15s ease}#${APP_ID} .nsit-value-result{display:flex;align-items:flex-start;gap:12px;min-height:54px;margin-top:12px}#${APP_ID} .nsit-value{flex:none;margin:0;color:var(--nsit-accent);font-size:34px;font-weight:750;letter-spacing:-1px;line-height:1;word-break:break-all}#${APP_ID} .nsit-value small{margin-right:4px;font-size:15px;font-weight:inherit}#${APP_ID} .nsit-value-result .nsit-price-preview{display:flex;flex:1;align-items:center;justify-content:flex-end;gap:8px;align-self:flex-start;min-width:0;padding:0;border:0;background:transparent;color:var(--nsit-muted);font-size:18px;font-weight:650;line-height:1.3;text-align:right;white-space:normal}#${APP_ID} .nsit-price-preview span{min-width:0}#${APP_ID} .nsit-price-preview b{display:inline-block;flex:none;font-size:34px;letter-spacing:-1px;line-height:1;white-space:nowrap}#${APP_ID} .nsit-price-preview[data-price-state="fair"]{color:var(--nsit-ok)}#${APP_ID} .nsit-price-preview[data-price-state="premium"]{color:var(--nsit-danger)}
        #${APP_ID} .nsit-formula{margin:0;font-size:14px;color:var(--nsit-muted)}#${APP_ID} .nsit-action-dock{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:12px;flex:none;padding:12px 18px;border-top:1px solid var(--nsit-line);background:var(--nsit-surface);box-shadow:0 -8px 18px var(--nsit-shadow-soft-6)}#${APP_ID} .nsit-toggle-group,#${APP_ID} .nsit-actions{display:flex;flex-wrap:wrap;gap:8px}#${APP_ID} .nsit-actions{justify-content:flex-end}#${APP_ID} .nsit-card-toggle{display:flex;align-items:center;gap:6px;color:var(--nsit-ink-soft);cursor:pointer;white-space:nowrap}#${APP_ID} .nsit-card-toggle input{width:15px;height:15px;margin:0;accent-color:var(--nsit-accent)}#${APP_ID} .nsit-config-check-toggle{position:relative;gap:4px}#${APP_ID} .nsit-config-check-help{display:grid;place-items:center;width:15px;height:15px;border:1px solid currentColor;border-radius:50%;font-size:10px;font-weight:700;line-height:1}#${APP_ID} .nsit-config-check-tooltip{position:absolute;z-index:10;bottom:calc(100% + 8px);left:0;width:310px;padding:9px 11px;border-radius:7px;background:var(--nsit-pill-bg-2);color:var(--nsit-pill-ink);font-size:12px;font-weight:400;line-height:1.55;white-space:normal;box-shadow:0 8px 18px var(--nsit-shadow-soft-3);opacity:0;pointer-events:none;transform:translateY(3px);transition:opacity .15s,transform .15s}#${APP_ID} .nsit-config-check-tooltip::after{position:absolute;top:100%;left:22px;border:5px solid transparent;border-top-color:var(--nsit-pill-bg-2);content:""}#${APP_ID} .nsit-config-check-toggle:hover .nsit-config-check-tooltip{opacity:1;transform:translateY(0)}#${APP_ID} button{border:1px solid var(--nsit-line-strong);border-radius:7px;background:var(--nsit-surface);color:var(--nsit-ink-soft-2);padding:8px 11px;font:inherit;cursor:pointer}#${APP_ID} button:hover{border-color:var(--nsit-accent);color:var(--nsit-accent-ink-2)}#${APP_ID} button.nsit-primary{background:var(--nsit-accent);border-color:var(--nsit-accent);color:var(--nsit-on-accent)}#${APP_ID} .nsit-status{position:absolute;right:18px;bottom:100%;max-width:calc(100% - 36px);margin:0 0 7px;padding:4px 7px;border-radius:5px;background:var(--nsit-pill-bg);color:var(--nsit-pill-ink);font-size:14px;opacity:0;pointer-events:none;transition:opacity .15s}.nsit-status:not(:empty){opacity:1}
        #${APP_ID} .nsit-trigger{display:inline;margin:0 7px 0 0;padding:3px 8px;border:1px solid var(--nsit-accent);border-radius:5px;background:var(--nsit-accent-soft);color:var(--nsit-accent-ink);font:600 13px/1.25 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;vertical-align:baseline}#${APP_ID} .nsit-trigger:hover{border-color:var(--nsit-accent-hover);background:var(--nsit-accent);color:var(--nsit-on-accent)}#${APP_ID} .nsit-buy-trigger{border-color:var(--nsit-info-line-3);background:var(--nsit-info-soft);color:var(--nsit-info-ink)}#${APP_ID} .nsit-buy-trigger:hover{border-color:var(--nsit-info-ink);background:var(--nsit-info)}#${APP_ID} .nsit-modal,#${APP_ID} .nsit-buy-modal{display:none;position:fixed;z-index:2147483647;inset:0;overflow:auto;padding:28px 16px;background:var(--nsit-scrim)}#${APP_ID}.nsit-open .nsit-modal,#${APP_ID}.nsit-buy-open .nsit-buy-modal{display:grid;place-items:center}#${APP_ID} .nsit-dialog-wrap{position:relative;width:min(980px,100%);max-height:calc(100vh - 56px);margin:auto}#${APP_ID} .nsit-modal .nsit-shell,#${APP_ID} .nsit-buy-shell{position:relative;display:flex;flex-direction:column;width:min(680px,100%);max-height:calc(100vh - 56px);margin:0;border:1px solid var(--nsit-line);border-radius:12px;background:var(--nsit-surface);box-shadow:0 20px 60px var(--nsit-shadow-2);overflow:hidden}#${APP_ID} .nsit-modal .nsit-shell{width:100%}#${APP_ID} .nsit-close{display:grid;place-items:center;width:28px;height:28px;padding:0;border:0;border-radius:50%;background:transparent;font-size:25px;line-height:1;color:var(--nsit-dim)}#${APP_ID} .nsit-close:hover{background:var(--nsit-hover-bg);color:var(--nsit-ink)}#${APP_ID} .nsit-head>div{min-width:0}#${APP_ID} .nsit-head>div:last-child{display:flex;align-items:center;gap:8px;white-space:nowrap}#${APP_ID} .nsit-personalization-trigger{display:inline-flex;align-items:center;height:28px;gap:5px;margin:0;padding:0 4px;border:0;background:transparent;color:var(--nsit-accent);font:inherit;font-weight:600;line-height:1}#${APP_ID} .nsit-personalization-trigger:hover{border-color:transparent;background:var(--nsit-warn-soft);color:var(--nsit-accent-ink-4)}#${APP_ID} .nsit-personalization-trigger svg{width:18px;height:18px;fill:currentColor}#${APP_ID} .nsit-head-divider{width:1px;height:18px;background:var(--nsit-line-strong)}#${APP_ID} .nsit-buy-shell{width:min(940px,100%);height:min(640px,calc(100vh - 56px))}#${APP_ID} .nsit-buy-body{display:grid;grid-template-columns:290px minmax(0,1fr);min-height:0;flex:1}#${APP_ID} .nsit-buy-catalog{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--nsit-line);background:var(--nsit-sunken)}#${APP_ID} .nsit-buy-catalog>header{padding:10px 14px 6px}#${APP_ID} .nsit-buy-catalog h3{font-size:15px}#${APP_ID} .nsit-buy-catalog>label{padding:0 14px 8px}#${APP_ID} .nsit-buy-catalog>label input{padding:7px 8px}#${APP_ID} [data-nsit-buy-catalog-results]{display:grid;align-content:start;gap:7px;min-height:0;overflow:auto;padding:0 10px 12px}#${APP_ID} .nsit-buy-catalog-result{display:grid;gap:3px;width:100%;padding:9px 10px;text-align:left}#${APP_ID} .nsit-buy-catalog-result strong{color:var(--nsit-ink)}#${APP_ID} .nsit-buy-catalog-result span,#${APP_ID} .nsit-buy-catalog-result small{color:var(--nsit-muted-2);font-size:12px;line-height:1.4}#${APP_ID} .nsit-buy-catalog-result:hover{border-color:var(--nsit-info-line-3);background:var(--nsit-info-soft)}#${APP_ID} .nsit-buy-form{overflow:auto;padding:0 18px 12px}#${APP_ID} .nsit-buy-form .nsit-section{padding:10px 0}#${APP_ID} .nsit-buy-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 10px}#${APP_ID} .nsit-buy-spec-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px 10px;margin-top:8px}#${APP_ID} .nsit-buy-price{display:grid;gap:6px}#${APP_ID} .nsit-buy-price-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 10px}#${APP_ID} .nsit-buy-price-option{display:grid;grid-template-columns:auto auto minmax(64px,78px) auto;align-items:center;gap:5px;padding:4px 2px;color:var(--nsit-ink-soft);cursor:pointer}#${APP_ID} .nsit-buy-price-option:has(input[type="radio"]:checked){color:var(--nsit-info-ink)}#${APP_ID} .nsit-buy-price-option input[type="radio"]{width:15px;height:15px;margin:0;accent-color:var(--nsit-info)}#${APP_ID} .nsit-buy-price-option input[type="number"]{width:100%;min-width:0;padding:4px 5px;font-size:13px}#${APP_ID} .nsit-buy-price-option:has(input[type="radio"]:checked) input[type="number"]{border-color:var(--nsit-info);color:var(--nsit-info-ink);box-shadow:0 0 0 2px var(--nsit-info-ring-2)}#${APP_ID} .nsit-buy-price-option em{font-style:normal;white-space:nowrap}#${APP_ID} .nsit-buy-tags{padding-top:1px}#${APP_ID} .nsit-buy-shell .nsit-action-dock{justify-content:space-between;gap:12px;padding:10px 18px}#${APP_ID} [data-nsit-buy-status]{margin-left:auto;text-align:right}@media(max-width:760px){#${APP_ID} .nsit-buy-shell{height:auto;max-height:calc(100vh - 16px)}#${APP_ID} .nsit-buy-body{grid-template-columns:1fr;overflow:auto}#${APP_ID} .nsit-buy-catalog{max-height:245px;border-right:0;border-bottom:1px solid var(--nsit-line)}#${APP_ID} .nsit-buy-form{overflow:visible}#${APP_ID} .nsit-buy-spec-grid{grid-template-columns:repeat(3,minmax(0,1fr))}#${APP_ID} .nsit-buy-price-options{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:520px){#${APP_ID} .nsit-buy-grid,#${APP_ID} .nsit-buy-price-options,#${APP_ID} .nsit-buy-spec-grid{grid-template-columns:1fr}#${APP_ID} .nsit-buy-modal{padding:8px}}
        #${APP_ID} .nsit-catalog-modal{display:none;position:fixed;z-index:2147483647;inset:0;padding:20px;background:var(--nsit-scrim)}#${APP_ID}.nsit-catalog-open .nsit-catalog-modal{display:grid;place-items:center}#${APP_ID} .nsit-catalog-dialog{width:min(720px,100%);max-height:calc(100vh - 40px);overflow:auto;border:1px solid var(--nsit-line);border-radius:12px;background:var(--nsit-surface);box-shadow:0 20px 60px var(--nsit-shadow-2)}#${APP_ID} .nsit-catalog-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;border-bottom:1px solid var(--nsit-line)}#${APP_ID} .nsit-catalog-head h3{font-size:16px}#${APP_ID} .nsit-catalog-head-copy{display:flex;align-items:baseline;gap:8px;min-width:0}#${APP_ID} .nsit-catalog-head-copy small{color:var(--nsit-muted);font-size:12px}#${APP_ID} .nsit-catalog-search{display:grid;grid-template-columns:1fr 1fr auto;gap:10px;padding:14px 16px;border-bottom:1px solid var(--nsit-line)}#${APP_ID} .nsit-catalog-search button{white-space:nowrap}#${APP_ID} .nsit-catalog-results{display:grid;gap:8px;min-height:88px;padding:14px 16px}#${APP_ID} .nsit-catalog-empty{margin:auto;color:var(--nsit-muted);font-size:14px}#${APP_ID} .nsit-catalog-result{display:grid;width:100%;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:11px 12px;text-align:left}#${APP_ID} .nsit-catalog-result strong{color:var(--nsit-ink)}#${APP_ID} .nsit-catalog-result span{color:var(--nsit-ink-soft);font-size:13px;line-height:1.55}#${APP_ID} .nsit-catalog-result small{align-self:end;color:var(--nsit-faint);font-size:12px;white-space:nowrap}#${APP_ID} .nsit-report-remarks{grid-template-columns:1fr}@media(max-width:820px){#${APP_ID} .nsit-body{display:block}#${APP_ID} .nsit-side{border-left:0;border-top:1px solid var(--nsit-line)}#${APP_ID} .nsit-value-card{position:static}}@media(max-width:520px){#${APP_ID} .nsit-grid,#${APP_ID} .nsit-basic .nsit-grid,#${APP_ID} .nsit-report-remarks,#${APP_ID} .nsit-asking-price,#${APP_ID} .nsit-catalog-search{grid-template-columns:1fr}#${APP_ID} .nsit-value-row-one,#${APP_ID} .nsit-value-row-two{grid-template-columns:repeat(3,minmax(0,1fr))}#${APP_ID} .nsit-basic .nsit-field--vendor,#${APP_ID} .nsit-basic .nsit-field--model,#${APP_ID} .nsit-basic .nsit-field--cpu,#${APP_ID} .nsit-basic .nsit-field--memory,#${APP_ID} .nsit-basic .nsit-field--disk,#${APP_ID} .nsit-basic .nsit-field--bandwidth,#${APP_ID} .nsit-basic .nsit-field--traffic,#${APP_ID} .nsit-basic .nsit-field--remainingTraffic{grid-column:auto}#${APP_ID} .nsit-modal{padding:8px}.nsit-star-note{display:none}#${APP_ID} .nsit-catalog-head-copy{align-items:flex-start;flex-direction:column;gap:2px}}
        #${APP_ID} .nsit-value-inputs .nsit-field--renewalAmount > span:first-child{display:flex;align-items:center;justify-content:space-between;gap:4px}#${APP_ID} .nsit-value-inputs .nsit-field--renewalAmount [data-nsit-amount-cny]{color:var(--nsit-ok-ink);font-size:12px;font-weight:650;white-space:nowrap}#${APP_ID} .nsit-field-icon{display:inline-flex;vertical-align:-3px;margin-right:4px;color:inherit}#${APP_ID} .nsit-field-icon svg,#${APP_ID} .nsit-value-heading-icon{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:4;stroke-linecap:round;stroke-linejoin:round}#${APP_ID} .nsit-field--askingPrice .nsit-field-icon,#${APP_ID} .nsit-field--askingPrice .nsit-field-icon svg{color:var(--nsit-ok)}#${APP_ID} .nsit-field--askingPremium .nsit-field-icon,#${APP_ID} .nsit-field--askingPremium .nsit-field-icon svg{color:var(--nsit-danger)}#${APP_ID} .nsit-value-heading-icon{display:inline-block;margin-right:4px;vertical-align:-3px}#${APP_ID} .nsit-contact-post-remarks{display:grid;gap:10px}#${APP_ID} .nsit-value-result{align-items:center}#${APP_ID} .nsit-value-result .nsit-price-preview{align-self:center}#${APP_ID} .nsit-price-typing{display:flex;align-items:flex-end;justify-content:flex-end;gap:8px;animation:nsit-type-in .24s steps(12,end)}@keyframes nsit-type-in{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}@keyframes nsit-progress-slide{from{width:0;opacity:0;transform:translateX(-8px)}to{width:62px;opacity:1;transform:translateX(0)}}#${APP_ID} .nsit-title-progress.is-visible{animation:nsit-progress-slide .32s ease-out}#${APP_ID} .nsit-vendor-picker input{padding-left:34px}#${APP_ID} .nsit-vendor-input-icon{position:absolute;z-index:2;top:50%;left:9px;transform:translateY(-50%)}#${APP_ID} .nsit-vendor-icon{position:relative;display:grid;place-items:center;flex:none;width:18px;height:18px;border-radius:4px;background:var(--nsit-chip);color:var(--nsit-ink-soft-3);font-size:11px;font-style:normal;overflow:hidden}#${APP_ID} .nsit-vendor-icon img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#fff}#${APP_ID} .nsit-vendor-icon b{font:700 11px/1 sans-serif}#${APP_ID} .nsit-picker-menu [data-nsit-picker-option]{display:flex;align-items:center;gap:7px}
      `;
    const modelSuggestionStyles = `
      #${APP_ID} .nsit-traffic-field{position:relative}#${APP_ID} .nsit-traffic-label{display:flex;align-items:center;justify-content:space-between;gap:6px}#${APP_ID} .nsit-traffic-label-actions{display:flex;align-items:center;gap:4px}#${APP_ID} .nsit-traffic-remaining-trigger{margin:0;padding:0;border:0;background:transparent;color:var(--nsit-ok);font-size:13px;font-weight:650;cursor:pointer;white-space:nowrap}#${APP_ID} .nsit-traffic-remaining-trigger:hover{color:var(--nsit-accent)}#${APP_ID} .nsit-traffic-remaining-trigger:disabled{color:var(--nsit-faint);cursor:not-allowed}#${APP_ID} .nsit-traffic-usage-popover{position:absolute;z-index:50;top:29px;right:0;display:grid;width:250px;gap:9px;border:1px solid var(--nsit-line-strong);border-radius:9px;background:var(--nsit-surface);padding:11px;box-shadow:0 10px 24px var(--nsit-shadow-soft-3);color:var(--nsit-ink-soft)}#${APP_ID} .nsit-traffic-usage-popover label{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:7px;white-space:nowrap;font-size:14px}#${APP_ID} .nsit-traffic-usage-popover label input{min-width:0;padding:5px 7px}#${APP_ID} .nsit-traffic-usage-popover label em{font-style:normal;white-space:nowrap}#${APP_ID} .nsit-traffic-slider-row{display:flex;align-items:center;gap:8px}#${APP_ID} .nsit-traffic-slider-row small{color:var(--nsit-muted);font-size:14px;text-align:right;white-space:nowrap}#${APP_ID} .nsit-traffic-usage-popover input[type="range"]{flex:1;min-width:0;height:6px;margin:4px 0;padding:0;border:0;background:linear-gradient(90deg,var(--nsit-chip-active-soft) 0 var(--nsit-traffic-used-percent,0%),var(--nsit-line) var(--nsit-traffic-used-percent,0%) 100%);accent-color:var(--nsit-chip-active-soft);appearance:none;-webkit-appearance:none}#${APP_ID} .nsit-traffic-usage-popover input[type="range"]:focus{border:0;box-shadow:none;outline:none}#${APP_ID} .nsit-traffic-usage-popover input[type="range"]::-webkit-slider-runnable-track{height:6px;border:0;border-radius:999px;background:transparent}#${APP_ID} .nsit-traffic-usage-popover input[type="range"]::-webkit-slider-thumb{width:16px;height:16px;margin-top:-5px;border:2px solid var(--nsit-chip-active-soft);border-radius:50%;background:var(--nsit-surface);box-shadow:0 1px 3px var(--nsit-accent-ring-3);-webkit-appearance:none}#${APP_ID} .nsit-traffic-usage-popover input[type="range"]::-moz-range-track{height:6px;border:0;border-radius:999px;background:var(--nsit-line)}#${APP_ID} .nsit-traffic-usage-popover input[type="range"]::-moz-range-progress{height:6px;border:0;border-radius:999px;background:var(--nsit-chip-active-soft)}#${APP_ID} .nsit-traffic-usage-popover input[type="range"]::-moz-range-thumb{width:16px;height:16px;border:2px solid var(--nsit-chip-active-soft);border-radius:50%;background:var(--nsit-surface);box-shadow:0 1px 3px var(--nsit-accent-ring-3)}#${APP_ID} .nsit-traffic-usage-presets{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}#${APP_ID} .nsit-traffic-usage-presets button{margin:0;padding:3px 0;border-radius:4px;color:var(--nsit-muted-2);font-size:12px}#${APP_ID} .nsit-traffic-usage-presets button:hover{border-color:var(--nsit-accent);background:var(--nsit-accent-soft);color:var(--nsit-accent-ink-2)}
      #${APP_ID} .nsit-model-suggest-menu{right:0;left:auto;width:min(400px,calc(100vw - 32px));max-width:none}
      #${APP_ID} .nsit-model-suggestion{grid-template-columns:minmax(0,1fr) auto}
      #${APP_ID} .nsit-model-suggestion strong{grid-column:1;grid-row:1;min-width:0;overflow:visible;text-overflow:clip}
      #${APP_ID} .nsit-model-suggestion small{grid-column:2;grid-row:1;justify-self:end;max-width:96px;overflow:hidden;text-overflow:ellipsis}
      #${APP_ID} .nsit-model-suggestion span{grid-column:auto;min-width:0;white-space:normal}
      #${APP_ID} .nsit-model-suggestion-vendor{grid-column:1;grid-row:2;color:var(--nsit-ink-soft-3)!important}
      #${APP_ID} .nsit-model-suggestion-spec{grid-column:2;grid-row:2;text-align:right}
      #${APP_ID} .nsit-model-suggestion-network{grid-column:1;grid-row:3;color:var(--nsit-ink-soft-3)!important}
      #${APP_ID} .nsit-model-suggestion-renewal{grid-column:2;grid-row:3;text-align:right}
      #${APP_ID} .nsit-machine-registered{margin-top:auto;border-color:var(--nsit-line-strong-2);background:var(--nsit-registered-soft);color:var(--nsit-ink-soft)}
      #${APP_ID} .nsit-machine-registered .nsit-machine-logo{border-radius:4px 4px 2px 2px;background:var(--nsit-chip-info-soft);color:var(--nsit-chip-info-ink)}
      #${APP_ID} .nsit-registered-machine-configs-modal{display:none;position:fixed;z-index:2147483647;inset:0;padding:20px;background:var(--nsit-scrim)}
      #${APP_ID}.nsit-registered-machine-configs-open .nsit-registered-machine-configs-modal{display:grid;place-items:center}
      #${APP_ID} .nsit-registered-machine-configs-dialog{display:flex;flex-direction:column;width:min(720px,100%);height:620px;max-height:calc(100vh - 40px);overflow:hidden;border:1px solid var(--nsit-line);border-radius:12px;background:var(--nsit-surface);box-shadow:0 20px 60px var(--nsit-shadow-2)}
      #${APP_ID} .nsit-registered-machine-configs-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;border-bottom:1px solid var(--nsit-line)}
      #${APP_ID} .nsit-registered-machine-configs-head h3{font-size:16px}
      #${APP_ID} .nsit-registered-machine-configs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));flex:1;align-content:start;gap:8px;min-height:0;overflow-y:auto;padding:14px 16px}
      #${APP_ID} .nsit-registered-machine-config{display:grid;gap:4px;border:1px solid var(--nsit-line-soft-3);border-radius:8px;background:var(--nsit-sunken);padding:11px 12px}
      #${APP_ID} .nsit-registered-machine-config strong{color:var(--nsit-ink)}
      #${APP_ID} .nsit-registered-machine-config span{color:var(--nsit-ink-soft);font-size:13px;line-height:1.55}
      #${APP_ID} .nsit-registered-machine-config small{color:var(--nsit-faint);font-size:12px}
      @media(max-width:620px){#${APP_ID} .nsit-registered-machine-configs{grid-template-columns:1fr}}
      #${APP_ID} [data-nsit-personal-tags]{display:contents}#${APP_ID} .nsit-personalization-modal{display:none;position:fixed;z-index:2147483647;inset:0;padding:20px;background:var(--nsit-scrim)}#${APP_ID}.nsit-personalization-open .nsit-personalization-modal:not(.nsit-flag-modal){display:grid;place-items:center}#${APP_ID} .nsit-personalization-dialog{display:flex;flex-direction:column;width:min(680px,100%);height:720px;max-height:calc(100vh - 40px);overflow:hidden;border:1px solid var(--nsit-line);border-radius:12px;background:var(--nsit-surface);box-shadow:0 20px 60px var(--nsit-shadow-2)}#${APP_ID} .nsit-personalization-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:none;padding:14px 16px;border-bottom:1px solid var(--nsit-line)}#${APP_ID} .nsit-personalization-head>div{display:flex;align-items:baseline;gap:8px;min-width:0}#${APP_ID} .nsit-personalization-head h3{font-size:16px}#${APP_ID} .nsit-personalization-head small{color:var(--nsit-muted);font-size:12px;white-space:nowrap}#${APP_ID} [data-nsit-personalization-body]{display:flex;flex:1 1 0;min-height:0;overflow:hidden}#${APP_ID} .nsit-personalization-form{display:flex;flex:1 1 0;min-height:0;flex-direction:column;overflow:hidden}#${APP_ID} .nsit-personalization-content{display:grid;flex:1 1 0;gap:16px;min-height:0;overflow:auto;padding:16px}#${APP_ID} .nsit-personalization-form section{display:grid;gap:9px}#${APP_ID} .nsit-setting-label{display:flex;align-items:baseline;gap:8px}#${APP_ID} .nsit-personalization-form h4{margin:0;white-space:nowrap;font-size:14px}#${APP_ID} .nsit-personalization-form p{margin:0;color:var(--nsit-muted);font-size:12px}#${APP_ID} .nsit-setting-checks{display:flex;flex-wrap:wrap;gap:8px 12px}#${APP_ID} .nsit-setting-checks label{display:flex;align-items:center;gap:5px;color:var(--nsit-ink-soft)}#${APP_ID} .nsit-setting-checks input{width:15px;height:15px;margin:0;accent-color:var(--nsit-accent)}#${APP_ID} .nsit-personalization-tags{align-items:center}#${APP_ID} .nsit-custom-tag-entry{display:inline-flex;gap:0}#${APP_ID} .nsit-custom-tag-entry input{width:100px;min-width:100px;height:32px;border-radius:999px 0 0 999px;padding:5px 8px;font-size:13px}#${APP_ID} .nsit-custom-tag-entry button{height:32px;margin-left:-1px;border-radius:0 999px 999px 0;padding:5px 8px;font-size:13px}#${APP_ID} .nsit-custom-tag-list{display:contents}#${APP_ID} .nsit-custom-tag{position:relative;display:inline-flex;align-items:center;border:1px solid var(--nsit-warn);border-radius:999px;background:var(--nsit-tag-payment-soft);padding:4px 20px 4px 9px;color:var(--nsit-tag-payment-ink);font-size:13px}#${APP_ID} .nsit-custom-tag button{position:absolute;top:-5px;right:-5px;display:grid;place-items:center;width:15px;height:15px;margin:0;padding:0;border:1px solid var(--nsit-line-strong);border-radius:50%;background:var(--nsit-surface);color:var(--nsit-muted);font-size:13px;line-height:1}#${APP_ID} .nsit-custom-tag button:hover{border-color:var(--nsit-danger);color:var(--nsit-danger)}#${APP_ID} .nsit-title-preview{border:1px solid var(--nsit-accent-line);border-radius:6px;background:var(--nsit-accent-soft-2);padding:7px 9px;color:var(--nsit-accent-ink-5);font-size:13px}#${APP_ID} .nsit-transfer-box{display:grid;grid-template-columns:1fr 1fr;gap:10px}#${APP_ID} .nsit-title-field-order{display:grid;align-content:start;gap:5px;min-height:180px;max-height:270px;margin:0;padding:8px;overflow:auto;border:1px solid var(--nsit-line-soft-3);border-radius:7px;list-style:none}#${APP_ID} .nsit-title-field-order::before{color:var(--nsit-faint);font-size:12px;font-weight:600}#${APP_ID} [data-nsit-title-field-available]::before{content:"所有字段"}#${APP_ID} [data-nsit-title-field-order]::before{content:"已选字段"}#${APP_ID} .nsit-title-field-order li{display:flex;align-items:center;gap:4px;border:1px solid var(--nsit-line-soft-3);border-radius:6px;padding:5px 7px;color:var(--nsit-ink-soft)}#${APP_ID} .nsit-title-field-order li span{margin-right:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#${APP_ID} .nsit-title-field-order button{padding:1px 5px;font-size:13px}#${APP_ID} [data-nsit-title-field-available] [data-action="remove-title-field"],#${APP_ID} [data-nsit-title-field-available] [data-action="move-title-field"],#${APP_ID} [data-nsit-title-field-order] [data-action="add-title-field"]{display:none}#${APP_ID} .nsit-value-card-style-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}#${APP_ID} .nsit-value-card-style{position:relative;display:block;min-width:0;cursor:pointer}#${APP_ID} .nsit-value-card-style>input{position:absolute;opacity:0;pointer-events:none}#${APP_ID} .nsit-value-card-style-preview{position:relative;display:block;overflow:hidden;aspect-ratio:2.18;border:2px solid var(--nsit-line-strong);border-radius:8px;background:var(--nsit-preview-bg);box-shadow:0 1px 2px var(--nsit-shadow-soft-4);transition:border-color .15s ease,box-shadow .15s ease}#${APP_ID} .nsit-value-card-style-preview>img{display:block;width:100%;height:100%;object-fit:cover}#${APP_ID} .nsit-value-card-style-preview>strong{position:absolute;right:6px;bottom:6px;padding:2px 6px;border-radius:4px;background:var(--nsit-surface-3);color:#fff;font-size:11px;line-height:1.35}#${APP_ID} .nsit-value-card-style>input:checked+.nsit-value-card-style-preview{border-color:var(--nsit-accent);box-shadow:0 0 0 3px var(--nsit-accent-ring-2)}#${APP_ID} .nsit-value-card-style>input:checked+.nsit-value-card-style-preview::after{position:absolute;top:5px;right:5px;display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:var(--nsit-accent);color:#fff;content:"✓";font-size:12px;font-weight:800}#${APP_ID} .nsit-personalization-form footer{display:flex;justify-content:flex-end;gap:8px;flex:none;padding:12px 16px;border-top:1px solid var(--nsit-line);background:var(--nsit-surface)}
        #${APP_ID} .nsit-value-card-custom-empty{display:grid;width:100%;height:100%;place-items:center;background:linear-gradient(135deg,var(--nsit-custom-from),var(--nsit-custom-to));color:var(--nsit-muted);font-size:12px}#${APP_ID} .nsit-value-card-upload{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:8px;color:var(--nsit-ink-soft);font-size:13px}#${APP_ID} .nsit-value-card-upload input{min-width:0;padding:5px}#${APP_ID} .nsit-value-card-upload small{grid-column:1/-1;color:var(--nsit-muted);font-size:12px}
        #${APP_ID} .nsit-body{position:relative}#${APP_ID} .nsit-inline-catalog{position:absolute;z-index:60;top:0;bottom:0;left:0;display:flex;flex-direction:column;width:320px;overflow:hidden;border-right:1px solid var(--nsit-line);background:var(--nsit-surface);box-shadow:8px 0 20px var(--nsit-shadow-soft);transform:translateX(-101%);transition:transform .22s ease}#${APP_ID} .nsit-inline-catalog-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex:none;padding:8px 14px;border-bottom:1px solid var(--nsit-line);background:linear-gradient(110deg,var(--nsit-head-from),var(--nsit-accent-soft))}#${APP_ID} .nsit-inline-catalog-head h3{font-size:15px}#${APP_ID} .nsit-inline-catalog-close{display:none}#${APP_ID}.nsit-machine-catalog-ready.nsit-inline-catalog-open .nsit-inline-catalog-close{display:grid}#${APP_ID} .nsit-inline-catalog-search{display:block;flex:none;padding:12px 14px 8px}#${APP_ID} .nsit-inline-catalog-search input{padding:8px 9px}#${APP_ID} .nsit-inline-catalog-results{display:grid;align-content:start;gap:7px;min-height:0;overflow:auto;padding:6px 10px 12px}#${APP_ID} .nsit-inline-catalog-result{display:grid;width:100%;gap:4px;margin:0;padding:10px;border-color:var(--nsit-line-soft-3);background:var(--nsit-surface);text-align:left}#${APP_ID} .nsit-inline-catalog-result:hover{background:var(--nsit-accent-soft)}#${APP_ID} .nsit-inline-catalog-result strong{color:var(--nsit-ink)}#${APP_ID} .nsit-inline-catalog-result span{color:var(--nsit-ink-soft);font-size:12px;line-height:1.5}#${APP_ID} .nsit-inline-catalog-result .nsit-inline-catalog-spec{display:flex;align-items:center;gap:8px;min-width:0}#${APP_ID} .nsit-inline-catalog-spec>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#${APP_ID} .nsit-inline-catalog-result small{flex:none;margin-left:auto;color:var(--nsit-faint);font-size:12px;white-space:nowrap}#${APP_ID} .nsit-catalog-drawer-toggle{position:absolute;z-index:4;top:50%;left:-32px;display:none;width:32px;height:52px;margin:0;padding:5px;transform:translateY(-50%);border-radius:8px 0 0 8px;background:var(--nsit-surface);box-shadow:-3px 4px 12px var(--nsit-shadow-soft-2)}#${APP_ID} .nsit-catalog-drawer-toggle svg{display:block;width:22px;height:22px}#${APP_ID}.nsit-inline-catalog-open .nsit-inline-catalog{transform:translateX(0)}#${APP_ID}.nsit-machine-catalog-ready:not(.nsit-inline-catalog-open) .nsit-catalog-drawer-toggle{display:grid;place-items:center}#${APP_ID}.nsit-catalog-required .nsit-side{display:none}#${APP_ID}.nsit-catalog-required .nsit-form{grid-column:1/-1}#${APP_ID}.nsit-catalog-required .nsit-inline-catalog{transform:translateX(0)}#${APP_ID}.nsit-catalog-required .nsit-catalog-drawer-toggle{display:none}@media(max-width:820px){#${APP_ID} .nsit-inline-catalog{width:min(320px,88vw)}}
        #${APP_ID}.nsit-catalog-required .nsit-body{display:grid;grid-template-columns:minmax(260px,.8fr) minmax(0,1.65fr)}#${APP_ID}.nsit-catalog-required .nsit-inline-catalog{position:relative;z-index:0;top:auto;bottom:auto;left:auto;width:auto;min-height:0;box-shadow:none;transform:none}#${APP_ID}.nsit-catalog-required .nsit-inline-catalog-results{flex:1}#${APP_ID}.nsit-catalog-required .nsit-form{grid-column:auto}@media(max-width:640px){#${APP_ID}.nsit-catalog-required .nsit-body{grid-template-columns:minmax(190px,.8fr) minmax(0,1.2fr)}}
        #${APP_ID} .nsit-catalog-drawer-toggle{display:none!important}#${APP_ID} .nsit-vendor-label{display:flex;align-items:center;justify-content:space-between;gap:8px}#${APP_ID} .nsit-machine-catalog-trigger{display:none;align-items:center;gap:4px;margin:-4px 0;padding:2px 5px;border:0;background:transparent;color:var(--nsit-muted);font-size:12px;line-height:18px;white-space:nowrap}#${APP_ID} .nsit-machine-catalog-trigger svg{width:18px;height:18px;flex:none}#${APP_ID} .nsit-machine-catalog-trigger:hover{background:var(--nsit-accent-soft);color:var(--nsit-accent-ink-2)}#${APP_ID}.nsit-machine-catalog-ready:not(.nsit-inline-catalog-open) .nsit-machine-catalog-trigger{display:inline-flex}
        #${APP_ID} .nsit-buy-form>.nsit-section:first-child{border-bottom:1px solid var(--nsit-line)}#${APP_ID} .nsit-buy-personalization-modal{display:none;position:fixed;z-index:2147483647;inset:0;padding:20px;background:var(--nsit-scrim)}#${APP_ID}.nsit-buy-personalization-open .nsit-buy-personalization-modal{display:grid;place-items:center}
        #${APP_ID} .nsit-buy-shell{width:min(1180px,100%)}#${APP_ID} .nsit-buy-body{grid-template-columns:260px minmax(0,1fr)}#${APP_ID} .nsit-buy-form{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(240px,.85fr);min-height:0;overflow:hidden;padding:0}#${APP_ID} .nsit-buy-main,#${APP_ID} .nsit-buy-side{min-width:0;min-height:0;overflow:auto;padding:0 18px 12px;box-shadow:inset 0 7px 9px -12px var(--nsit-shadow-soft-7)}#${APP_ID} .nsit-buy-side{border-left:1px solid var(--nsit-line);background:var(--nsit-sunken)}#${APP_ID} .nsit-buy-side .nsit-buy-contact-grid{grid-template-columns:1fr}#${APP_ID} .nsit-buy-side .nsit-buy-tags-field{grid-column:auto}#${APP_ID} .nsit-buy-main .nsit-buy-price-options{grid-template-columns:repeat(2,minmax(0,1fr))}#${APP_ID} .nsit-buy-main .nsit-currency-picker{width:132px}#${APP_ID} [data-nsit-buy-personalization-body]{display:flex;flex:1 1 0;min-height:0;overflow:hidden}#${APP_ID} [data-nsit-buy-personalization-body] .nsit-personalization-content{align-content:start;grid-auto-rows:max-content}#${APP_ID} [data-nsit-buy-personalization-body] .nsit-title-field-order{min-height:240px;max-height:330px}@media(max-width:760px){#${APP_ID} .nsit-buy-form{grid-template-columns:1fr;overflow:visible}#${APP_ID} .nsit-buy-main,#${APP_ID} .nsit-buy-side{overflow:visible}#${APP_ID} .nsit-buy-side{border-top:1px solid var(--nsit-line);border-left:0}}
    `;
    injectStyles(`${styles}\n${modelSuggestionStyles}\n#${APP_ID} .nsit-buy-shell{--nsit-accent:var(--nsit-info)}#${APP_ID} .nsit-buy-shell .nsit-head{background:linear-gradient(110deg,var(--nsit-head-from-2),var(--nsit-info-soft))}#${APP_ID} .nsit-buy-shell .nsit-star-note a,#${APP_ID} .nsit-buy-shell .nsit-personalization-trigger{color:var(--nsit-info)}#${APP_ID} .nsit-buy-shell .nsit-personalization-trigger:hover{background:var(--nsit-info-soft);color:var(--nsit-info-ink)}#${APP_ID} .nsit-buy-shell button:hover{border-color:var(--nsit-info);color:var(--nsit-info-ink)}#${APP_ID} .nsit-buy-shell button.nsit-primary,#${APP_ID} .nsit-buy-shell button.nsit-primary:hover{border-color:var(--nsit-info);background:var(--nsit-info);color:var(--nsit-on-accent)}#${APP_ID} .nsit-buy-shell button.nsit-primary:hover{background:var(--nsit-info-ink)}#${APP_ID} .nsit-buy-shell input:not([type="radio"]):focus,#${APP_ID} .nsit-buy-shell textarea:focus{border-color:var(--nsit-info);box-shadow:0 0 0 3px var(--nsit-info-ring)}#${APP_ID} .nsit-buy-personalization-modal{--nsit-accent:var(--nsit-info)}#${APP_ID} .nsit-buy-personalization-modal button:hover{border-color:var(--nsit-info);color:var(--nsit-info-ink)}#${APP_ID} .nsit-buy-personalization-modal button.nsit-primary{border-color:var(--nsit-info);background:var(--nsit-info);color:var(--nsit-on-accent)}#${APP_ID} .nsit-buy-personalization-modal button.nsit-primary:hover{background:var(--nsit-info-ink)}#${APP_ID} .nsit-buy-personalization-modal input:focus{border-color:var(--nsit-info);box-shadow:0 0 0 3px var(--nsit-info-ring)}#${APP_ID} .nsit-buy-personalization-modal .nsit-title-preview{border-color:var(--nsit-info-line-2);background:var(--nsit-info-soft);color:var(--nsit-info-ink)}#${APP_ID} .nsit-buy-personalization-modal .nsit-tag--transfer input:checked+span{border-color:var(--nsit-tag-transfer-line);background:var(--nsit-tag-transfer-soft);color:var(--nsit-tag-transfer-ink)}#${APP_ID} .nsit-buy-price-option{justify-self:start;background:transparent!important;text-align:left}#${APP_ID} .nsit-buy-price-option:has(input[type="radio"]:checked){background:transparent!important;color:var(--nsit-info-ink)}#${APP_ID} .nsit-buy-price{gap:5px}#${APP_ID} .nsit-buy-price-option input[type="radio"]{appearance:auto;width:15px;height:15px;border:initial;border-radius:initial;background:initial;accent-color:var(--nsit-info);box-shadow:none}#${APP_ID} .nsit-buy-price-option input[type="radio"]:checked{background:initial}#${APP_ID} .nsit-buy-price-option input[name^="buyPriceValue-"]{height:30px;border:0;border-bottom:1px solid var(--nsit-knob-off);border-radius:0;background:transparent;box-shadow:none;font-size:14px}#${APP_ID} .nsit-buy-price-option>span,#${APP_ID} .nsit-buy-price-option>em{display:flex;align-items:center;height:30px;line-height:30px}#${APP_ID} .nsit-buy-price-option input[name^="buyPriceValue-"]::placeholder{font-size:14px}#${APP_ID} .nsit-buy-price-option input[name^="buyPriceValue-"]:focus{border:0;border-bottom:1px solid var(--nsit-info);box-shadow:none}#${APP_ID} .nsit-buy-price-option input[type="radio"]:focus{outline:0;box-shadow:none}#${APP_ID} .nsit-buy-price-option:has(input[type="radio"]:checked)>span,#${APP_ID} .nsit-buy-price-option:has(input[type="radio"]:checked)>em,#${APP_ID} .nsit-buy-price-option:has(input[type="radio"]:checked) input[name^="buyPriceValue-"]{color:var(--nsit-info-ink);background:transparent;box-shadow:none}#${APP_ID} .nsit-buy-price-option:has(input[type="radio"]:checked) input[name^="buyPriceValue-"]{border:0;border-bottom:1px solid var(--nsit-info)}#${APP_ID} .nsit-buy-contact-grid{grid-template-columns:repeat(4,minmax(0,1fr))}#${APP_ID} .nsit-buy-tags-field{grid-column:span 3}#${APP_ID} .nsit-buy-catalog>label{margin:6px 0;padding:0 10px}#${APP_ID} .nsit-buy-contact-grid+.nsit-buy-grid{margin-top:10px}#${APP_ID} .nsit-buy-shell .nsit-actions{margin-left:auto}`);
    injectStyles(`.message-input .mde-toolbar>#${APP_ID} .nsit-editor-segment{align-self:center;flex:none;margin:0 4px 0 auto;white-space:nowrap}.message-input .mde-toolbar>#${APP_ID} .nsit-editor-segment>.nsit-trigger{margin:0}`);
    injectStyles(`#${APP_ID} .nsit-tag--contact input:checked+span{border-color:var(--nsit-tag-contact-line);background:var(--nsit-tag-contact-soft);color:var(--nsit-tag-contact-ink)}`);
    injectStyles(featureFlagStyles());
    injectStyles(`#${APP_ID} .nsit-trigger.nsit-calc-trigger{border-color:var(--nsit-ok-line);background:var(--nsit-ok-soft);color:var(--nsit-ok-ink)}#${APP_ID} .nsit-trigger.nsit-calc-trigger:hover{border-color:var(--nsit-ok);background:var(--nsit-ok);color:var(--nsit-on-accent)}#${APP_ID} .nsit-calc-modal{display:none;position:fixed;z-index:2147483647;inset:0;overflow:auto;padding:28px 16px;background:var(--nsit-scrim)}#${APP_ID}.nsit-calc-open .nsit-calc-modal{display:grid;place-items:center}#${APP_ID} .nsit-calc-dialog{display:flex;flex-direction:column;width:min(1180px,100%);max-height:calc(100vh - 56px);border:1px solid var(--nsit-line);border-radius:12px;background:var(--nsit-surface);box-shadow:0 20px 60px var(--nsit-shadow-2);overflow:hidden}#${APP_ID} .nsit-calc-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:none;padding:12px 18px;border-bottom:1px solid var(--nsit-line);background:linear-gradient(110deg,var(--nsit-head-from),var(--nsit-accent-soft))}#${APP_ID} .nsit-calc-head-copy{display:flex;align-items:baseline;gap:9px;min-width:0}#${APP_ID} .nsit-calc-head-copy h3{font-size:16px}#${APP_ID} .nsit-calc-body{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));min-height:0;overflow:auto}#${APP_ID} .nsit-calc-panel{display:flex;flex-direction:column;gap:12px;min-width:0;padding:16px 18px}#${APP_ID} .nsit-calc-panel+.nsit-calc-panel{border-left:1px solid var(--nsit-line)}#${APP_ID} .nsit-calc-panel h4{margin:0;color:var(--nsit-ink);font-size:15px}#${APP_ID} .nsit-calc-panel-head{display:flex;align-items:center;justify-content:space-between;gap:10px}#${APP_ID} .nsit-calc-panel-head button{width:auto;height:auto;margin:0;padding:0;border:0;background:transparent;color:var(--nsit-ok-ink);font-size:16px;line-height:1;cursor:pointer}#${APP_ID} .nsit-calc-hint{margin:0;color:var(--nsit-muted);font-size:12px}#${APP_ID} .nsit-calc-value-card{margin:0}#${APP_ID} .nsit-calc-value-card .nsit-value-row-two{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr) minmax(0,1fr)}#${APP_ID} .nsit-calc-value-card .nsit-value-heading{flex-wrap:wrap;gap:6px 10px}#${APP_ID} .nsit-calc-value-card .nsit-value-heading>span:first-child{white-space:nowrap}#${APP_ID} .nsit-calc-value-card .nsit-rate-value{order:3;width:100%;margin-right:0}#${APP_ID} .nsit-calc-value-card .nsit-value-heading>.nsit-rate-value strong{font-size:12px}#${APP_ID} .nsit-calc-value-card .nsit-value-stats strong{font-size:13px}#${APP_ID} .nsit-calc-value-card .nsit-value{font-size:30px}#${APP_ID} .nsit-calc-value-card .nsit-value-result .nsit-price-preview{font-size:15px}#${APP_ID} .nsit-calc-value-card .nsit-price-preview b{font-size:24px}#${APP_ID} .nsit-calc-progress{display:block;flex:none;width:62px;height:6px;overflow:hidden;border-radius:999px;background:var(--nsit-progress-track)}#${APP_ID} .nsit-calc-progress>i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--nsit-progress-from),var(--nsit-progress-to));transition:width .15s ease}#${APP_ID} .nsit-calc-rates{display:grid;gap:10px}#${APP_ID} .nsit-calc-rate-row{display:grid;grid-template-columns:24px 132px 166px minmax(0,1fr);align-items:center;gap:8px;padding:8px 10px;border-radius:9px;background:var(--nsit-raised)}#${APP_ID} .nsit-calc-rate-row .nsit-picker input{padding:6px 26px 6px 8px;font-size:13px}#${APP_ID} .nsit-calc-rate-row .nsit-picker-toggle{right:5px;width:16px;height:16px}#${APP_ID} .nsit-calc-rate-row .nsit-picker-toggle i{width:14px;height:14px;background-size:14px 14px}#${APP_ID} .nsit-calc-rate-row .nsit-calc-rate-amount{padding:6px 8px;text-align:right;font-size:15px;font-weight:650}#${APP_ID} .nsit-calc-rate-remove{display:grid;place-items:center;width:24px;height:24px;margin:0;padding:0;border:0!important;background:transparent!important;box-shadow:none!important;color:var(--nsit-muted);cursor:pointer}#${APP_ID} .nsit-calc-rate-remove:hover{color:var(--nsit-danger)}#${APP_ID} .nsit-calc-rate-remove svg{width:20px;height:20px;fill:currentColor}#${APP_ID} .nsit-calc-rate-gap{display:block}#${APP_ID} .nsit-calc-rate-line{min-width:0;overflow:hidden;color:var(--nsit-muted);font-size:12px;text-overflow:ellipsis;white-space:nowrap}#${APP_ID} .nsit-calc-add{border-style:dashed;color:var(--nsit-ok-ink)}#${APP_ID} .nsit-calc-insert{padding:8px 10px;border:1px dashed var(--nsit-line-strong);border-radius:8px;background:var(--nsit-sunken);color:var(--nsit-muted-2);font-size:13px;line-height:1.5;word-break:break-all}#${APP_ID} .nsit-calc-foot{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));flex:none;border-top:1px solid var(--nsit-line);background:var(--nsit-surface);box-shadow:0 -8px 18px var(--nsit-shadow-soft-6)}#${APP_ID} .nsit-calc-foot-cell{display:flex;justify-content:flex-end;padding:12px 18px}#${APP_ID} .nsit-calc-foot-cell+.nsit-calc-foot-cell{border-left:1px solid var(--nsit-line)}#${APP_ID} .nsit-calc-status{grid-column:1/-1;padding:0 18px;color:var(--nsit-muted);font-size:13px;text-align:right}#${APP_ID} .nsit-calc-status:empty{display:none}#${APP_ID} .nsit-calc-status:not(:empty){padding-bottom:12px}@media(max-width:1080px){#${APP_ID} .nsit-calc-body{grid-template-columns:1fr}#${APP_ID} .nsit-calc-panel+.nsit-calc-panel{border-top:1px solid var(--nsit-line);border-left:0}#${APP_ID} .nsit-calc-foot{grid-template-columns:1fr}#${APP_ID} .nsit-calc-foot-cell+.nsit-calc-foot-cell{border-top:1px solid var(--nsit-line);border-left:0}}`);
    // 剩余价值的回填预览是多行文本，保留换行。
    // 实时汇率挪到「剩余价值」标题旁（压过上面对应的「独占一行」规则），并补上回本那一行。
    // 汇率计算收起时底部只剩剩余价值那一格，对照表的回填按钮跟着面板一起收进去。
    injectStyles(`#${APP_ID} .nsit-calc-dialog:not([data-nsit-convert="open"]) .nsit-calc-foot{grid-template-columns:1fr}#${APP_ID} .nsit-calc-dialog:not([data-nsit-convert="open"]) .nsit-calc-foot-cell:has([data-action="fill-calc-convert"]){display:none}`);
    // 汇率计算默认收起来、弹窗改成靠右停靠，展开时才恢复两栏宽度（压过上面居中和 1180px 那套）。
    injectStyles(`#${APP_ID} .nsit-calc-insert{white-space:pre-wrap}#${APP_ID} .nsit-calc-value-card .nsit-rate-value{order:0;width:auto;margin-right:auto}#${APP_ID} .nsit-calc-value-card .nsit-value small{font-size:20px}#${APP_ID} .nsit-calc-value-card .nsit-value-result{margin-top:6px;padding-bottom:10px}#${APP_ID} .nsit-calc-modal input:disabled{background:var(--nsit-sunken);color:var(--nsit-faint);cursor:not-allowed}#${APP_ID} .nsit-calc-payback-fields{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);padding-top:10px;border-top:1px solid var(--nsit-line)}#${APP_ID} .nsit-calc-payback-result{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;margin-top:8px}#${APP_ID} .nsit-calc-payback-result b{flex:none;color:var(--nsit-accent);font-size:18px;font-weight:750;line-height:1.2}#${APP_ID} .nsit-calc-payback-result[data-state="done"] b{color:var(--nsit-ok)}#${APP_ID} .nsit-calc-payback-result small{min-width:0;color:var(--nsit-muted);font-size:12px}#${APP_ID} .nsit-calc-foot-cell{gap:10px}#${APP_ID} .nsit-calc-foot-cell .nsit-card-toggle{font-size:13px}#${APP_ID} .nsit-calc-dialog{position:relative}#${APP_ID}.nsit-calc-generating .nsit-calc-loading{display:grid}#${APP_ID}.nsit-calc-open .nsit-calc-modal{place-items:center end}#${APP_ID} .nsit-calc-dialog{width:min(620px,100%)}#${APP_ID} .nsit-calc-body{grid-template-columns:1fr}#${APP_ID} .nsit-calc-panel+.nsit-calc-panel{border-top:1px solid var(--nsit-line);border-left:0}#${APP_ID} .nsit-calc-convert-body{display:grid;gap:12px;min-width:0}#${APP_ID} .nsit-calc-panel-head .nsit-calc-convert-toggle{display:inline-flex;align-items:center;gap:7px;color:var(--nsit-ink);font-size:15px;font-weight:600}#${APP_ID} .nsit-calc-panel-head .nsit-calc-convert-entry{gap:6px;padding:3px 8px;border:1px solid var(--nsit-info-line-3);border-radius:6px;background:var(--nsit-info-soft);color:var(--nsit-info-ink);font-size:13px;line-height:1.5}#${APP_ID} .nsit-calc-panel-head .nsit-calc-convert-entry:hover{border-color:var(--nsit-info-ink);background:var(--nsit-info);color:var(--nsit-on-info)}#${APP_ID} .nsit-calc-chevron{display:block;width:7px;height:7px;border-right:1.6px solid currentColor;border-bottom:1.6px solid currentColor;transform:rotate(-45deg);transition:transform .15s ease}#${APP_ID} .nsit-calc-dialog[data-nsit-convert="open"] .nsit-calc-chevron{transform:rotate(135deg)}#${APP_ID} .nsit-calc-dialog[data-nsit-convert="open"] .nsit-calc-convert-entry{display:none}#${APP_ID} .nsit-calc-dialog:not([data-nsit-convert="open"]) .nsit-calc-panel[data-nsit-calc-panel="convert"]{display:none}@media(min-width:1081px){#${APP_ID} .nsit-calc-dialog[data-nsit-convert="open"]{width:min(1180px,100%)}#${APP_ID} .nsit-calc-dialog[data-nsit-convert="open"] .nsit-calc-body{grid-template-columns:repeat(2,minmax(0,1fr))}#${APP_ID} .nsit-calc-dialog[data-nsit-convert="open"] .nsit-calc-panel+.nsit-calc-panel{border-top:0;border-left:1px solid var(--nsit-line)}}`);
    injectStyles(`#${APP_ID} .nsit-editor-segment{display:inline-flex;align-items:stretch;margin:0 7px 0 0;vertical-align:baseline;isolation:isolate}#${APP_ID} .nsit-editor-segment>.nsit-trigger{display:inline-flex;align-items:center;margin:0;border-radius:0;vertical-align:baseline;white-space:nowrap}#${APP_ID} .nsit-editor-segment>.nsit-trigger:first-child,#${APP_ID} .nsit-editor-segment>.nsit-trigger.is-first-visible{border-top-left-radius:5px;border-bottom-left-radius:5px}#${APP_ID} .nsit-editor-segment>.nsit-trigger:last-child,#${APP_ID} .nsit-editor-segment>.nsit-trigger.is-last-visible{border-top-right-radius:5px;border-bottom-right-radius:5px}#${APP_ID} .nsit-editor-segment>.nsit-trigger+.nsit-trigger{margin-left:-1px}#${APP_ID} .nsit-editor-segment>.nsit-trigger:hover,#${APP_ID} .nsit-editor-segment>.nsit-trigger:focus-visible{position:relative;z-index:2}`);
    injectStyles(`#${APP_ID} .nsit-admin-call{position:relative;z-index:0;display:inline-flex;align-items:center;margin:0 7px 0 0;vertical-align:baseline;isolation:isolate}#${APP_ID} .nsit-admin-call:hover{z-index:30}#${APP_ID} .nsit-admin-call>.nsit-trigger{display:inline-flex;align-items:center;gap:4px;margin:0;vertical-align:baseline}#${APP_ID} .nsit-trigger.nsit-admin-call-trigger{border-color:var(--nsit-danger-edge);background:var(--nsit-danger-soft-3);color:var(--nsit-danger-ink)}#${APP_ID} .nsit-trigger.nsit-admin-call-trigger:hover{border-color:var(--nsit-danger);background:var(--nsit-danger);color:var(--nsit-on-accent)}#${APP_ID} .nsit-admin-call-menu{display:none;position:absolute;z-index:40;top:calc(100% + 5px);left:0;min-width:132px;padding:5px;border:1px solid var(--nsit-line-strong);border-radius:8px;background:var(--nsit-surface);box-shadow:0 8px 18px var(--nsit-shadow-soft)}#${APP_ID} .nsit-admin-call-menu::before{position:absolute;right:0;bottom:100%;left:0;height:6px;content:""}#${APP_ID} .nsit-admin-call:hover .nsit-admin-call-menu{display:grid;gap:2px}#${APP_ID} .nsit-admin-call-menu button{display:block;width:100%;margin:0;padding:7px 9px;border:0;border-radius:5px;background:transparent;color:var(--nsit-ink-soft-5);font:600 13px/1.25 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;text-align:left;white-space:nowrap}#${APP_ID} .nsit-admin-call-menu button:hover{background:var(--nsit-danger-soft-3);color:var(--nsit-danger-ink)}`);
    app.innerHTML = `
      ${editorSegmentMarkup(replyMode)}
      ${adminCall ? adminCallMarkup() : ''}
      ${buyTemplateMarkup()}
      <div class="nsit-modal" aria-hidden="true">
      <div class="nsit-dialog-wrap">
        ${machineTabsMarkup()}
      <div class="nsit-shell" role="dialog" aria-modal="true" aria-label="${replyMode ? '回帖出鸡模板' : '单机转让帖模板'}">
        <header class="nsit-head"><div class="nsit-head-copy"><h2>${replyMode ? '回帖出鸡' : '出鸡'}</h2>${starNoteMarkup()}</div><div><button type="button" class="nsit-personalization-trigger" data-action="open-personalization"><svg viewBox="0 0 1024 1024" aria-hidden="true"><path d="M204.060444 555.463111c-14.506667 1.763556-26.225778 15.473778-27.761777 32.540445-2.104889 23.324444 14.620444 43.064889 34.702222 40.618666 14.449778-1.763556 26.168889-15.530667 27.761778-32.654222 2.048-23.324444-14.791111-42.951111-34.702223-40.504889zM265.102222 495.388444c21.845333-2.275556 39.480889-22.926222 41.472-48.583111 2.503111-33.507556-21.219556-61.44-49.777778-58.368-21.788444 2.275556-39.424 22.869333-41.415111 48.583111-2.616889 33.336889 21.219556 61.269333 49.720889 58.368zM415.687111 252.586667c-28.501333 2.104889-51.655111 29.240889-53.475555 62.691555-2.161778 40.448 26.453333 74.069333 60.984888 71.452445 28.558222-2.104889 51.655111-29.240889 53.475556-62.691556 2.104889-40.618667-26.453333-74.069333-60.984889-71.452444z m206.336-15.36c-35.100444 2.56-63.431111 35.84-65.649778 76.970666-2.730667 49.777778 32.426667 91.079111 74.865778 87.779556 35.157333-2.56 63.488-35.896889 65.706667-76.970667 2.787556-49.777778-32.369778-91.022222-74.922667-87.779555zM967.111111 263.793778a35.441778 0 0 0-9.841778-23.04l-0.682666-0.682667a26.510222 26.510222 0 0 0-18.773334-8.192 26.908444 26.908444 0 0 0-21.617777 11.605333l-342.072889 461.653334-43.52 100.352 1.137777 1.024-4.949333 13.312 11.093333-6.940445 1.536 1.536 78.051556-63.715555 342.698667-462.506667a37.603556 37.603556 0 0 0 6.940444-24.462222z m-68.835555 234.609778c-13.767111-1.649778-26.737778 8.704-30.378667 24.291555-6.940444 28.899556-19.342222 75.719111-35.157333 114.801778-22.812444 56.604444-64.967111 135.395556-135.736889 189.212444-72.248889 55.068444-142.904889 66.56-189.44 66.56-37.034667 0-72.248889-7.168-101.831111-20.764444-26.908444-12.344889-46.421333-28.899556-54.954667-46.648889-3.413333-7.111111-7.224889-15.075556-11.207111-23.665778-17.237333-36.522667-36.636444-78.051556-49.777778-90.851555-15.928889-15.473778-39.139556-17.635556-59.847111-17.635556-8.135111 0-40.846222 1.536-48.583111 1.536-33.109333 0-49.493333-7.623111-56.149334-26.282667-17.806222-49.607111-7.281778-134.144 26.851556-215.267555C204.8 328.362667 299.747556 236.657778 412.444444 202.24c40.049778-12.401778 81.294222-22.186667 121.457778-22.186667 85.674667 0 188.017778 38.570667 252.757334 90.680889 11.377778 9.102222 26.965333 6.826667 35.783111-5.802666 10.410667-14.791111 7.111111-36.807111-6.826667-46.648889-23.324444-16.497778-58.026667-39.936-86.414222-55.296A392.931556 392.931556 0 0 0 539.875556 113.777778c-68.152889 0-148.935111 19.228444-217.429334 55.409778-78.222222 41.073778-135.395556 99.783111-179.598222 173.112888-36.408889 60.302222-67.868444 130.389333-80.213333 197.973334-7.509333 41.244444-6.826667 67.413333-2.389334 103.082666 4.209778 34.304 13.425778 61.667556 26.908445 79.246223 22.414222 29.468444 51.598222 43.918222 89.144889 43.918222 13.880889 0 56.32-5.859556 63.146666-5.859556 7.395556 0 12.231111 1.365333 14.392889 4.437334 6.428444 8.704 14.449778 26.282667 23.779556 46.819555 7.509333 16.554667 15.928889 35.328 25.429333 53.191111 12.060444 22.869333 36.920889 47.445333 66.56 65.592889 27.022222 16.554667 71.964444 36.408889 132.323556 36.408889 72.135111 0 148.48-27.704889 226.986666-82.261333 74.979556-52.110222 123.164444-139.605333 150.357334-203.776 19.057778-44.942222 34.759111-102.4 43.861333-139.832889 4.835556-20.309333-6.997333-40.732444-24.803556-42.837333z"/></svg><span>个性化设置</span></button><i class="nsit-head-divider" aria-hidden="true"></i><button type="button" class="nsit-close" data-action="close" aria-label="关闭表单" title="关闭">×</button></div></header>
        <div class="nsit-body">
          ${inlineMachineCatalogMarkup()}
          <form id="nsit-form" class="nsit-form" novalidate>
            ${basicConfigMarkup()}
            ${valueCardMarkup()}
            ${replyMode ? '' : `<div class="nsit-title-divider" aria-hidden="true"></div>${section('', ['postTitle'], '', 'nsit-post-title')}`}
          </form>
          <aside class="nsit-side">${reportsAndRemarksMarkup()}${transferTagsMarkup()}${contactAndPostRemarksMarkup()}</aside>
        </div>
        <div class="nsit-action-dock"><div class="nsit-toggle-group"><label class="nsit-card-toggle"><input type="checkbox" name="generateCard" checked>生成剩余价值图片</label>${replyMode ? '' : '<label class="nsit-card-toggle nsit-config-check-toggle"><input type="checkbox" name="checkMachineConfig" checked><span>授权检查配置并提示</span><i class="nsit-config-check-help" aria-hidden="true">?</i><span class="nsit-config-check-tooltip" role="tooltip">感谢贡献机器配置，配置包含厂商、型号、CPU、内存、硬盘、带宽、流量、续费周期和续费金额，请确认配置信息准确。出鸡时使用配置将看到贡献者的昵称。</span></label>'}</div><div class="nsit-actions"><button type="button" class="nsit-primary" data-action="fill">${replyMode ? '回填文本模式' : '生成文本模式'}</button><button type="button" data-action="fill-table">${replyMode ? '回填表格模式' : '生成表格模式'}</button><button type="button" data-action="clear">清空表单</button></div><div class="nsit-status" role="status"></div></div>
        <div class="nsit-generation-loading" aria-hidden="true"><div class="nsit-generation-loading-content" role="status" aria-live="polite"><i class="nsit-generation-spinner" aria-hidden="true"></i><span>正在生成，请稍候…</span></div></div>
      </div>
      <button type="button" class="nsit-catalog-drawer-toggle" data-action="toggle-inline-machine-catalog" aria-label="打开机器配置库" title="打开机器配置库"><svg viewBox="0 0 1024 1024" aria-hidden="true"><path d="M224.304762 951.398942a290.043034 52.373898 0 1 0 580.086067 0 290.043034 52.373898 0 1 0-580.086067 0Z" fill="#C5C1BD"></path><path d="M404.182011 772.244092h79.102645v155.315696h-79.102645zM472.809877 956.094533h-61.403881c-18.782363 0-34.313933-15.53157-34.313933-34.313933v-12.280776c0-18.782363 15.53157-34.313933 34.313933-34.313933h61.403881c18.782363 0 34.313933 15.53157 34.313933 34.313933v12.280776c0 19.143563-15.53157 34.313933-34.313933 34.313933zM551.551323 772.244092h79.102645v155.315696h-79.102645zM620.179189 956.094533h-61.40388c-18.782363 0-34.313933-15.53157-34.313933-34.313933v-12.280776c0-18.782363 15.53157-34.313933 34.313933-34.313933h61.40388c18.782363 0 34.313933 15.53157 34.313933 34.313933v12.280776c0 19.143563-15.53157 34.313933-34.313933 34.313933z" fill="#EFA124"></path><path d="M131.115344 703.977425l-19.504762-13.725573c-30.340741-21.671958-37.564727-63.932275-15.892769-94.273016L285.347443 328.330159c21.671958-30.340741 63.932275-37.564727 94.273016-15.892769l19.504761 13.725573c30.340741 21.671958 37.564727 63.932275 15.892769 94.273016l-189.990829 267.648677c-20.949559 30.340741-63.571076 37.564727-93.911816 15.892769zM900.469841 703.977425l19.504762-13.725573c30.340741-21.671958 37.564727-63.932275 15.892769-94.273016l-189.990829-267.648677c-21.671958-30.340741-63.932275-37.564727-94.273016-15.892769l-19.504762 13.725573c-30.340741 21.671958-37.564727 63.932275-15.892769 94.273016l189.990829 267.648677c21.310758 30.340741 63.932275 37.564727 94.273016 15.892769z" fill="#F2B121"></path><path d="M832.203175 499.177425c0 202.994004-107.998589 338.804938-315.688184 338.804938-195.047619 0-315.688183-135.810935-315.688183-338.804938S342.416931 103.302998 516.87619 103.302998s315.326984 192.880423 315.326985 395.874427z" fill="#F5D021"></path><path d="M621.623986 403.459612c-28.173545 0-50.929101-28.534744-50.929101-63.571076 0-35.036332 22.755556-63.571076 50.929101-63.571076s50.929101 28.534744 50.9291 63.571076c0.361199 35.036332-22.755556 63.571076-50.9291 63.571076zM409.961199 403.459612c-28.173545 0-50.929101-28.534744-50.9291-63.571076 0-35.036332 22.755556-63.571076 50.9291-63.571076s50.929101 28.534744 50.929101 63.571076c0.361199 35.036332-22.755556 63.571076-50.929101 63.571076z" fill="#1F1204"></path><path d="M514.347795 373.84127c-35.75873 0-65.015873 28.895944-65.015873 67.183069 0 27.089947 29.257143 33.591534 65.015873 33.591534s65.015873-6.862787 65.015873-33.591534c-0.361199-38.648325-29.257143-67.183069-65.015873-67.183069z" fill="#F29D27"></path><path d="M515.070194 443.913933c-24.922751 0-40.454321-9.391182-41.17672-9.752381-4.334392-2.889594-5.779189-8.668783-3.250793-13.003175 2.889594-4.334392 8.668783-5.779189 13.003174-3.250793 1.083598 0.722399 27.812346 15.892769 67.544268-0.722399 4.695591-2.167196 10.47478 0.361199 12.280776 5.05679 2.167196 4.695591-0.361199 10.47478-5.05679 12.280776-16.253968 7.223986-30.70194 9.391182-43.343915 9.391182z" fill="#DA4E2A"></path><path d="M607.898413 81.269841c0-30.340741-24.561552-54.902293-54.902293-54.902292-13.725573 0-26.006349 5.05679-35.75873 13.003174-9.752381-8.307584-22.033157-13.003175-35.75873-13.003174-30.340741 0-54.902293 24.561552-54.902293 54.902292s24.561552 54.902293 54.902293 54.902293c3.973192 0 7.585185-0.361199 11.558377-1.083598v24.922751s88.132628-23.116755 99.691005-40.81552c9.391182-9.752381 15.17037-23.477954 15.170371-37.925926z" fill="#E34227"></path></svg></button>
      </div>
      </div>
      <div class="nsit-catalog-modal" aria-hidden="true">
        <section class="nsit-catalog-dialog" role="dialog" aria-modal="true" aria-label="共享机器配置">
          <header class="nsit-catalog-head"><div class="nsit-catalog-head-copy"><h3>查询历史出鸡</h3><small>如果搜不到想出的🐔，请你提交第一份配置</small></div><button type="button" class="nsit-close" data-action="close-machine-catalog" aria-label="关闭查询历史出鸡">×</button></header>
          <form class="nsit-catalog-search" data-nsit-catalog-search><input name="catalogVendor" placeholder="厂商（模糊搜索）" autocomplete="off"><input name="catalogModel" placeholder="型号（模糊搜索）" autocomplete="off"><button type="submit">搜索</button></form>
          <div class="nsit-catalog-results" data-nsit-catalog-results><p class="nsit-catalog-empty">输入厂商或型号后搜索共享配置。</p></div>
        </section>
      </div>
      <div class="nsit-registered-machine-configs-modal" aria-hidden="true">
        <section class="nsit-registered-machine-configs-dialog" role="dialog" aria-modal="true" aria-label="已注册机器配置">
          <header class="nsit-registered-machine-configs-head"><div><h3>已注册机器配置</h3><small>仅首次上报配置会成为贡献者</small></div><button type="button" class="nsit-close" data-action="close-registered-machine-configs" aria-label="关闭已注册机器配置">×</button></header>
          <div class="nsit-registered-machine-configs" data-nsit-registered-machine-configs><p class="nsit-catalog-empty">正在查询…</p></div>
        </section>
      </div>
      <div class="nsit-personalization-modal" aria-hidden="true"><section class="nsit-personalization-dialog" role="dialog" aria-modal="true" aria-label="个性化配置"><header class="nsit-personalization-head"><div><h3>个性化配置</h3><small>仅保存到当前浏览器本地</small></div><button type="button" class="nsit-close" data-action="close-personalization" aria-label="关闭个性化配置">×</button></header><div data-nsit-personalization-body></div></section></div>
      <div class="nsit-buy-personalization-modal" aria-hidden="true"><section class="nsit-personalization-dialog" role="dialog" aria-modal="true" aria-label="收鸡个性化配置"><header class="nsit-personalization-head"><div><h3>收鸡个性化配置</h3><small>仅保存到当前浏览器本地</small></div><button type="button" class="nsit-close" data-action="close-buy-personalization" aria-label="关闭收鸡个性化配置">×</button></header><div data-nsit-buy-personalization-body></div></section></div>
      ${featureFlagDialogMarkup()}
      ${replyMode ? calcModalMarkup() : ''}
      `;
    const personalizationIcon = app.querySelector('[data-action="open-personalization"] svg');
    if (personalizationIcon) personalizationIcon.innerHTML = '<path d="M512 42.666667c123.093333 0 241.962667 43.946667 330.24 123.434666C930.688 245.674667 981.333333 354.645333 981.333333 469.333333a256 256 0 0 1-256 256h-96a32.042667 32.042667 0 0 0-25.6 51.2l12.8 17.066667a117.418667 117.418667 0 0 1-32.213333 170.197333A117.333333 117.333333 0 0 1 522.666667 981.333333H512a469.333333 469.333333 0 1 1 0-938.666666z m0 85.333333a384 384 0 1 0 0 768h10.666667a32.042667 32.042667 0 0 0 25.6-51.2l-12.8-17.066667a117.418667 117.418667 0 0 1 32.213333-170.197333A117.333333 117.333333 0 0 1 629.333333 640H725.333333l8.448-0.213333A170.666667 170.666667 0 0 0 896 469.333333c0-89.002667-39.253333-175.36-110.848-239.829333C713.429333 164.906667 615.253333 128 512 128z m-234.666667 341.333333a64 64 0 1 1 0 128 64 64 0 0 1 0-128z m469.333334-85.333333a64 64 0 1 1 0 128 64 64 0 0 1 0-128z m-384-128a64 64 0 1 1 0 128 64 64 0 0 1 0-128z m213.333333-42.666667a64 64 0 1 1 0 128 64 64 0 0 1 0-128z" fill="currentColor"></path>';
    return app;
  }

  // 「点个 star」提示行：出鸡/收鸡、抽奖配置、抽奖与中奖弹窗共用同一份文案和图标
  function starNoteMarkup() {
    return '<small class="nsit-star-note">如果你觉得有帮助，请给我一个<a href="https://github.com/ruoqianfengshao/nodeseek-issue-template" target="_blank" rel="noopener noreferrer" aria-label="打开 GitHub 仓库"><svg class="nsit-github-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C6.477 2 2 6.477 2 12c0 4.418 2.865 8.167 6.839 9.49.5.092.682-.217.682-.483 0-.237-.009-.866-.013-1.7-2.782.604-3.369-1.34-3.369-1.34-.455-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.004.07 1.532 1.03 1.532 1.03.892 1.529 2.341 1.087 2.91.831.091-.646.349-1.087.635-1.337-2.22-.253-4.555-1.11-4.555-4.944 0-1.092.39-1.985 1.029-2.684-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0 1 12 6.8c.85.004 1.706.115 2.505.337 1.909-1.294 2.748-1.025 2.748-1.025.546 1.377.202 2.394.1 2.647.64.699 1.028 1.592 1.028 2.684 0 3.843-2.338 4.688-4.566 4.937.359.309.678.92.678 1.854 0 1.338-.012 2.418-.012 2.747 0 .268.18.58.688.482A10.002 10.002 0 0 0 22 12c0-5.523-4.477-10-10-10Z"/></svg></a><a href="https://github.com/ruoqianfengshao/nodeseek-issue-template" target="_blank" rel="noopener noreferrer">小星星</a>，感谢</small>';
  }

  function luckyTriggerMarkup() {
    return '<button type="button" class="nsit-lucky-trigger" data-nsit-lucky-trigger aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true">🎁</span><b data-nsit-lucky-trigger-label>抽奖配置</b></button>';
  }

  function luckyDialogMarkup() {
    const reply = LUCKY_REPLY_OPTIONS.map(([value, label], index) => `<label class="nsit-lucky-option"><input type="radio" name="luckyReply" value="${value}"${index === 0 ? ' checked' : ''}><span>${escapeHtml(label)}</span></label>`).join('');
    const interactions = LUCKY_INTERACTION_OPTIONS.map(([value, label]) => `<label class="nsit-lucky-option"><input type="checkbox" name="luckyInteraction" value="${value}"><span>${escapeHtml(label)}</span></label>`).join('');
    const positions = LUCKY_POSITION_OPTIONS.map(([value, label], index) => `<label class="nsit-lucky-option"><input type="radio" name="luckyPosition" value="${value}"${index === 0 ? ' checked' : ''}><span>${escapeHtml(label)}</span></label>`).join('');
    return `<div class="nsit-lucky-modal" data-nsit-lucky-modal aria-hidden="true">
      <section class="nsit-lucky-dialog" role="dialog" aria-modal="true" aria-label="抽奖设置">
        <header class="nsit-lucky-head"><div class="nsit-lucky-head-copy"><div class="nsit-lucky-head-title"><h3>抽奖配置</h3>${starNoteMarkup()}</div></div><button type="button" class="nsit-lucky-close" data-nsit-lucky-action="close" aria-label="关闭抽奖配置"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button></header>
        <div class="nsit-lucky-body">
          <div class="nsit-lucky-form">
          <section class="nsit-lucky-section">
            <h4>抽奖信息</h4>
            <div class="nsit-lucky-grid nsit-lucky-time-row">
              <label class="nsit-lucky-field"><span class="nsit-lucky-label-row">开奖时间<em class="nsit-lucky-countdown" data-nsit-lucky-countdown></em></span><input type="datetime-local" name="luckyTime" step="60" data-nsit-lucky-time></label>
              <label class="nsit-lucky-field"><span>奖品数量</span><input type="number" name="luckyCount" min="1" step="1" inputmode="numeric" value="1"></label>
              <label class="nsit-lucky-field"><span>起始楼层</span><input type="number" name="luckyStart" min="0" step="1" inputmode="numeric" value="1"></label>
            </div>
            <label class="nsit-lucky-option nsit-lucky-dedupe"><input type="checkbox" name="luckyDedupe" checked><span>楼层去重（同一用户只算一次）</span></label>
          </section>
          <section class="nsit-lucky-section">
            <h4>参与方式</h4>
            <div class="nsit-lucky-group"><span class="nsit-lucky-group-label">回复内容</span><div class="nsit-lucky-options">${reply}</div><input class="nsit-lucky-extra" data-nsit-lucky-reply-text placeholder="回复需要包含的文字" hidden></div>
            <div class="nsit-lucky-group"><span class="nsit-lucky-group-label">互动（与回复是且的关系）</span><div class="nsit-lucky-options">${interactions}<span class="nsit-lucky-interaction-note"><a href="https://www.nodeseek.com/post-815077-1" target="_blank" rel="noopener noreferrer">版规明确允许抽奖贴要点赞，不允许要鸡腿</a></span></div></div>
            <p class="nsit-lucky-hint">NodeSeek 的抽奖工具仅按楼层计算，点赞和回复内容只能写进说明，需要自行核对</p>
            <label class="nsit-lucky-option nsit-lucky-fallback" hidden><input type="checkbox" data-nsit-lucky-fallback checked><span>不满足条件时顺延至下一位</span></label>
          </section>
          </div>
          <aside class="nsit-lucky-preview-panel">
            <section class="nsit-lucky-panel-block">
              <h4>正文回写</h4>
              <div class="nsit-lucky-grid nsit-lucky-writeback-row">
                <div class="nsit-lucky-field"><span>写入位置</span><div class="nsit-lucky-options">${positions}</div></div>
                <div class="nsit-lucky-field"><span>显示信息</span><div class="nsit-lucky-options"><label class="nsit-lucky-option"><input type="checkbox" data-nsit-lucky-show="participation" checked><span>参与方式</span></label><label class="nsit-lucky-option"><input type="checkbox" data-nsit-lucky-show="time" checked><span>开奖时间</span></label><label class="nsit-lucky-option"><input type="checkbox" data-nsit-lucky-show="count" checked><span>中奖人数</span></label></div></div>
                <label class="nsit-lucky-field nsit-lucky-wide"><span>标题</span><input name="luckyHeading" value="${escapeHtml(LUCKY_DEFAULT_HEADING)}" placeholder="支持 Markdown，留空则不写标题"></label>
              </div>
            </section>
            <section class="nsit-lucky-panel-block">
              <h4>写进正文的内容</h4>
              <pre class="nsit-lucky-preview" data-nsit-lucky-preview></pre>
              <p class="nsit-lucky-hint">预览里的 __POST_ID__ 是占位：保存后整块会插入正文，帖子发布时自动换成真实帖子 ID。</p>
            </section>
          </aside>
        </div>
        <footer class="nsit-lucky-foot">
          <span class="nsit-lucky-foot-hint">只对当前页面这一次发布生效；保存即插入正文，发布后自动替换帖子 ID</span>
          <span class="nsit-lucky-status" data-nsit-lucky-status role="status"></span>
          <button type="button" data-nsit-lucky-action="close">取消</button>
          <button type="button" class="nsit-lucky-primary" data-nsit-lucky-action="save">保存本次抽奖</button>
        </footer>
      </section>
    </div>
    <div class="nsit-lucky-confirm" data-nsit-lucky-confirm>
      <section class="nsit-lucky-dialog nsit-lucky-confirm-dialog" role="dialog" aria-modal="true" aria-label="正文里已有抽奖模板">
        <header class="nsit-lucky-head"><div><h3>抽奖配置冲突</h3></div><button type="button" class="nsit-lucky-close" data-nsit-lucky-action="confirm-cancel" aria-label="关闭确认弹窗"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button></header>
        <div class="nsit-lucky-confirm-body"><p>原有抽奖配置被手改动过，请确认生成策略</p></div>
        <footer class="nsit-lucky-foot"><span class="nsit-lucky-status"></span><button type="button" data-nsit-lucky-action="confirm-cancel">取消</button><button type="button" data-nsit-lucky-action="confirm-keep">保留编辑器内容</button><button type="button" class="nsit-lucky-primary" data-nsit-lucky-action="confirm-overwrite">强制覆盖</button></footer>
      </section>
    </div>`;
  }

  function luckyStyles() {
    return `
      .nsit-lucky-trigger{display:inline-flex;align-items:center;gap:4px;margin:0 0 0 8px;padding:3px 8px;border:1px solid var(--nsit-accent);border-radius:5px;background:var(--nsit-accent-soft);color:var(--nsit-accent-ink);font:600 13px/1.25 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;white-space:nowrap;vertical-align:middle;cursor:pointer}
      .nsit-lucky-trigger:hover{border-color:var(--nsit-accent-hover);background:var(--nsit-accent);color:var(--nsit-on-accent)}
      .nsit-lucky-trigger[data-nsit-lucky-armed]{border-color:var(--nsit-accent);background:var(--nsit-accent);color:var(--nsit-on-accent)}
      .nsit-lucky-trigger[data-nsit-lucky-armed]:hover{border-color:var(--nsit-accent-hover);background:var(--nsit-accent-hover)}
      .nsit-lucky-dialog{display:flex;flex-direction:column;width:min(960px,100%);min-width:0;max-width:100%;max-height:min(660px,92vh);overflow:hidden;border-radius:12px;background:var(--nsit-surface);color:var(--nsit-ink);font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-shadow:0 20px 48px var(--nsit-shadow-soft-8)}
      .nsit-lucky-dialog input,.nsit-lucky-dialog pre{max-width:100%}
      .nsit-lucky-close{display:grid;place-items:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:var(--nsit-dim);cursor:pointer}
      .nsit-lucky-close:hover{background:var(--nsit-hover-bg);color:var(--nsit-ink)}
      .nsit-lucky-body{display:grid;flex:1 1 auto;min-height:0;overflow:hidden;grid-template-columns:minmax(0,1fr) minmax(320px,1.05fr)}
      .nsit-lucky-form{min-width:0;overflow-y:auto;overscroll-behavior:contain;padding:4px 18px 12px}
      .nsit-lucky-preview-panel{min-width:0;overflow-y:auto;overscroll-behavior:contain;padding:14px 18px;border-left:1px solid var(--nsit-line-soft);background:var(--nsit-sunken)}
      .nsit-lucky-panel-block{padding:12px 0;border-bottom:1px solid var(--nsit-line-soft)}
      .nsit-lucky-panel-block:first-child{padding-top:0}
      .nsit-lucky-panel-block:last-child{padding-bottom:0;border-bottom:0}
      .nsit-lucky-panel-block h4{margin:0 0 8px;font-size:14px}
      .nsit-lucky-section{padding:12px 0;border-bottom:1px solid var(--nsit-line-soft)}
      .nsit-lucky-section:last-of-type{border-bottom:0}
      .nsit-lucky-section h4{margin:0 0 8px;font-size:14px}
      .nsit-lucky-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px}
      .nsit-lucky-time-row{grid-template-columns:1.4fr minmax(0,1fr) minmax(0,1fr)}
      .nsit-lucky-writeback-row{grid-template-columns:2fr 3fr}
      .nsit-lucky-wide{grid-column:1/-1}
      .nsit-lucky-field{display:grid;gap:5px;min-width:0}
      .nsit-lucky-field>span,.nsit-lucky-group-label{color:var(--nsit-ink-soft);font-size:14px}
      .nsit-lucky-label-row{display:flex;align-items:baseline;gap:8px;min-width:0}
      /* 剩余时间推到这一行最右边 */
      .nsit-lucky-countdown{margin-left:auto;font-style:normal;color:var(--nsit-accent-ink-5);font-size:12px;white-space:nowrap}
      .nsit-lucky-countdown:empty{display:none}
      .nsit-lucky-dialog input[type="datetime-local"],.nsit-lucky-dialog input[type="number"],.nsit-lucky-dialog input[type="text"],.nsit-lucky-dialog input[type="search"],.nsit-lucky-dialog input:not([type]){width:100%;min-width:0;padding:8px 9px;border:1px solid var(--nsit-line-strong);border-radius:7px;background:var(--nsit-surface);color:var(--nsit-ink);font:inherit;outline:none}
      .nsit-lucky-dialog input:focus{border-color:var(--nsit-accent);box-shadow:0 0 0 3px var(--nsit-accent-ring)}
      .nsit-lucky-options{display:flex;flex-wrap:wrap;gap:8px;margin-top:5px}
      .nsit-lucky-option{display:inline-flex;align-items:center;gap:6px;color:var(--nsit-ink-soft-2);cursor:pointer}
      .nsit-lucky-dialog .nsit-lucky-option input{flex:none;width:15px;height:15px;margin:0;padding:0;border:1px solid var(--nsit-input-line);border-radius:4px;background:var(--nsit-surface);box-shadow:none;outline:none;appearance:none;-webkit-appearance:none;cursor:pointer}
      .nsit-lucky-dialog .nsit-lucky-option input[type="radio"]{border-radius:50%}
      .nsit-lucky-dialog .nsit-lucky-option input:checked{border-color:var(--nsit-accent);outline:none;box-shadow:none}
      .nsit-lucky-dialog .nsit-lucky-option input[type="radio"]:checked{border:5px solid var(--nsit-accent);background:var(--nsit-surface)}
      .nsit-lucky-dialog .nsit-lucky-option input[type="checkbox"]:checked{background:var(--nsit-accent) center/11px 11px no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M20 6L9 17l-5-5' fill='none' stroke='%23fff' stroke-width='3.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}
      .nsit-lucky-dialog .nsit-lucky-option input:focus,.nsit-lucky-dialog .nsit-lucky-option input:focus-visible,.nsit-lucky-dialog .nsit-lucky-option input:active{outline:none;box-shadow:none}
      .nsit-lucky-option[hidden],.nsit-lucky-extra[hidden]{display:none}
      .nsit-lucky-group{margin-top:10px}
      .nsit-lucky-extra{margin-top:7px}
      .nsit-lucky-dedupe{margin-top:10px}
      .nsit-lucky-fallback{margin-top:10px}
      .nsit-lucky-interaction-note{align-self:center;color:var(--nsit-muted);font-size:12px;line-height:1.5}
      .nsit-lucky-interaction-note a{color:var(--nsit-info-ink);text-decoration:underline;text-underline-offset:2px}
      .nsit-lucky-interaction-note a:hover{color:var(--nsit-info)}
      .nsit-lucky-hint{margin:8px 0 0;color:var(--nsit-muted);font-size:12px;line-height:1.6}
      .nsit-lucky-preview{margin:0;padding:10px 12px;border:1px solid var(--nsit-line-soft-4);border-radius:8px;background:var(--nsit-surface);color:var(--nsit-ink-soft-4);font:12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;word-break:break-all}
      .nsit-lucky-preview-panel .nsit-lucky-hint{margin-top:8px}
      @media (max-width:760px){.nsit-lucky-dialog{width:min(560px,100%)}.nsit-lucky-body{grid-template-columns:1fr;overflow-y:auto}.nsit-lucky-form,.nsit-lucky-preview-panel{overflow:visible;padding:4px 18px}.nsit-lucky-preview-panel{border-top:1px solid var(--nsit-line-soft);border-left:0;background:transparent}}
      .nsit-lucky-foot{display:flex;align-items:center;gap:8px;padding:12px 18px;border-top:1px solid var(--nsit-line);background:var(--nsit-surface)}
      .nsit-lucky-foot button{margin:0;padding:8px 11px;border:1px solid var(--nsit-line-strong);border-radius:7px;background:var(--nsit-surface);color:var(--nsit-ink-soft-2);font:inherit;cursor:pointer}
      .nsit-lucky-foot button:hover{border-color:var(--nsit-accent);color:var(--nsit-accent-ink-2)}
      .nsit-lucky-foot button.nsit-lucky-primary{border-color:var(--nsit-accent);background:var(--nsit-accent);color:var(--nsit-on-accent)}
      .nsit-lucky-foot button.nsit-lucky-primary:hover{background:var(--nsit-accent-hover-3);border-color:var(--nsit-accent-hover-3)}
      .nsit-lucky-foot .nsit-lucky-status{flex:0 0 auto;color:var(--nsit-danger-ink);font-size:12px}
      .nsit-lucky-foot-hint{flex:1 1 auto;min-width:0;color:var(--nsit-muted);font-size:12px;line-height:1.5}
      .nsit-lucky-notice{position:fixed;z-index:100001;right:18px;bottom:18px;display:none;max-width:min(420px,92vw);padding:12px 14px;border:1px solid var(--nsit-line-strong);border-radius:10px;background:var(--nsit-surface);color:var(--nsit-ink);font:13px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-shadow:0 12px 30px var(--nsit-shadow-soft-9)}
      .nsit-lucky-notice.is-open{display:block}
      .nsit-lucky-notice[data-nsit-lucky-tone="success"]{border-color:var(--nsit-notice-ok-line);background:var(--nsit-notice-ok-bg)}
      .nsit-lucky-notice[data-nsit-lucky-tone="error"]{border-color:var(--nsit-danger-line-3);background:var(--nsit-notice-err-bg)}
      .nsit-lucky-notice p{margin:0}
      .nsit-lucky-notice code{display:block;margin-top:6px;padding:6px 8px;border-radius:6px;background:var(--nsit-inset);color:var(--nsit-ink-soft-4);font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}
      .nsit-lucky-notice-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}
      .nsit-lucky-notice-actions button{margin:0;padding:5px 9px;border:1px solid var(--nsit-line-strong);border-radius:6px;background:var(--nsit-surface);color:var(--nsit-ink-soft-2);font:inherit;font-size:12px;cursor:pointer}
      .nsit-lucky-notice-actions button:hover{border-color:var(--nsit-accent);color:var(--nsit-accent-ink-2)}
      .nsit-lucky-confirm{position:fixed;z-index:100001;inset:0;display:none;align-items:center;justify-content:center;padding:24px;background:var(--nsit-scrim-3)}
      .nsit-lucky-confirm.is-open{display:flex}
      .nsit-lucky-confirm .nsit-lucky-dialog{width:min(460px,100%);max-height:min(440px,84vh)}
      .nsit-lucky-confirm-body{padding:16px 18px 20px;color:var(--nsit-ink-soft);font-size:14px;line-height:1.8}
      .nsit-lucky-confirm-body p{margin:0}
    `;
  }

function formValues(app) {
    const form = app.querySelector('#nsit-form');
    const values = Object.fromEntries(new FormData(form).entries());
    values.transferTags = Array.from(app.querySelectorAll('[name="transferTags"]:checked'), (input) => input.value);
    return values;
  }

  function personalSettings() {
    const defaults = {
      presetTags: [], customTags: [], titleFields: DEFAULT_TITLE_FIELDS, tgContact: '', postRemarks: '', renewalFields: DEFAULT_RENEWAL_FIELDS, valueCardStyle: 'stardew-spring', customValueCardBackground: '',
    };
    try {
      const saved = JSON.parse(localStorage.getItem(PERSONALIZATION_KEY) || '{}');
      const legacyTgContact = localStorage.getItem(TG_CONTACT_KEY)?.trim() || '';
      return {
        ...defaults,
        ...saved,
        presetTags: Array.isArray(saved.presetTags) ? saved.presetTags.filter((tag) => PRESET_TRANSFER_TAGS.includes(tag)) : defaults.presetTags,
        customTags: Array.isArray(saved.customTags) ? saved.customTags.filter(Boolean) : (Array.isArray(saved.machineTags) ? saved.machineTags.filter(Boolean) : defaults.customTags),
        postRemarks: String(saved.postRemarks || (Array.isArray(saved.remarks) ? saved.remarks.filter(Boolean).join('\n') : saved.remarks) || '').trim(),
        titleFields: Array.isArray(saved.titleFields) ? saved.titleFields.filter((name) => TITLE_FIELD_OPTIONS.some(([value]) => value === name)) : defaults.titleFields,
        renewalFields: Array.isArray(saved.renewalFields) ? saved.renewalFields.filter((name) => DEFAULT_RENEWAL_FIELDS.includes(name)) : defaults.renewalFields,
        valueCardStyle: VALUE_CARD_STYLES.some(([value]) => value === saved.valueCardStyle) ? saved.valueCardStyle : defaults.valueCardStyle,
        customValueCardBackground: typeof saved.customValueCardBackground === 'string' && saved.customValueCardBackground.startsWith('data:image/') ? saved.customValueCardBackground : '',
        tgContact: String(saved.tgContact || legacyTgContact).trim(),
      };
    } catch (_) { return defaults; }
  }

  function savePersonalSettings(settings) {
    localStorage.setItem(PERSONALIZATION_KEY, JSON.stringify(settings));
  }

  /* 功能开关 -----------------------------------------------------------------
   * 只决定对应界面要不要出现：关掉后入口/标记会被移除，但监听、观察器和
   * 后台请求照常运行，重新打开即恢复。改动即时生效，不需要刷新页面。
   * ------------------------------------------------------------------------- */

  let featureFlagCache = null;

  function featureFlags() {
    if (featureFlagCache) return featureFlagCache;
    let saved = {};
    try {
      const parsed = JSON.parse(localStorage.getItem(FEATURE_FLAGS_KEY) || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed;
    } catch (_) { /* 配置损坏时按默认全开 */ }
    featureFlagCache = { ...DEFAULT_FEATURE_FLAGS, ...saved };
    return featureFlagCache;
  }

  function featureEnabled(key) {
    return featureFlags()[key] !== false;
  }

  function saveFeatureFlags(flags) {
    featureFlagCache = { ...DEFAULT_FEATURE_FLAGS, ...flags };
    try {
      localStorage.setItem(FEATURE_FLAGS_KEY, JSON.stringify(featureFlagCache));
    } catch (_) { /* 存储不可用时仅本次生效 */ }
  }

  function featureFlagDialog() {
    return document.querySelector('.nsit-flag-modal');
  }

  function syncFeatureFlagDialog() {
    const flags = featureFlags();
    document.querySelectorAll('[data-nsit-flag]').forEach((input) => { input.checked = flags[input.dataset.nsitFlag] !== false; });
  }

  // 功能开关弹窗跟「个性化设置」同壳，挂在 #nsit-app 里，所以显隐由 app 上的类控制。
  // 列表页没有编辑器、不会建 #nsit-app；菜单要能在任何页面打开设置，
  // 这时临时建一个空壳（不显示任何模板入口）来承载这个弹窗。
  function featureFlagHost() {
    const existing = document.querySelector(`#${APP_ID}`);
    if (existing) return existing;
    const host = createApp({ replyMode: true });
    host.dataset.nsitFlagHost = '';
    host.querySelectorAll('.nsit-trigger, .nsit-buy-trigger, .nsit-calc-trigger').forEach((button) => { button.style.display = 'none'; });
    document.body.append(host);
    wireFeatureFlagDialog(host);
    return host;
  }

  // 开关弹窗的交互自己挂：列表页的宿主是 createApp 直接建的，不会走 initialize() 里的统一接线，
  // 不然弹窗里的勾选和按钮全都点不动。
  function wireFeatureFlagDialog(app) {
    const modal = app.querySelector('.nsit-flag-modal');
    if (!modal || modal.dataset.nsitWired) return;
    modal.dataset.nsitWired = '1';
    modal.addEventListener('change', (event) => {
      const flag = event.target.closest('[data-nsit-flag]');
      if (flag) toggleFeatureFlag(flag);
    });
    modal.addEventListener('click', (event) => {
      if (event.target.closest('[data-action="close-flags"]')) { closeFeatureFlagDialog(app); return; }
      if (event.target.closest('[data-action="reset-flags"]')) { resetFeatureFlags(app); return; }
      if (event.target === modal) closeFeatureFlagDialog(app);
    });
  }

  function openFeatureFlagDialog(app) {
    if (!app) return;
    syncFeatureFlagDialog(app);
    app.classList.add('nsit-flag-open');
    featureFlagDialog()?.setAttribute('aria-hidden', 'false');
  }

  function closeFeatureFlagDialog(app) {
    app.classList.remove('nsit-flag-open');
    featureFlagDialog()?.setAttribute('aria-hidden', 'true');
  }

  function toggleFeatureFlag(input) {
    saveFeatureFlags({ ...featureFlags(), [input.dataset.nsitFlag]: input.checked });
    applyFeatureFlags();
  }

  function resetFeatureFlags(app) {
    saveFeatureFlags(DEFAULT_FEATURE_FLAGS);
    syncFeatureFlagDialog(app);
    applyFeatureFlags();
  }

  // 开关变化后按新状态重画各处界面：这些渲染函数都是幂等的，开着会补上、关掉会移除。
  function applyFeatureFlags() {
    const app = document.querySelector(`#${APP_ID}`);
    if (app) applyEditorFeatureFlags(app);
    renderLuckyTrigger();
    renderLuckyNotifyEntries();
    renderLuckyAnnounceButton();
    renderTradeStatusActions();
    renderRepliedPostMenu();
    renderRepliedPostLabels();
    ensurePostFilterTrigger();
    filterPostListItems();
  }

  // 编辑器里的三个入口共用一个 #nsit-app，所以只切按钮显隐，不重建弹窗。
  // 用内联 display：脚本自己的 .nsit-trigger{display:inline} 会盖过 [hidden]。
  function applyEditorFeatureFlags(app) {
    // 临时宿主（列表页用来承载设置弹窗的空壳）不该露出任何模板入口
    if (app.dataset.nsitFlagHost !== undefined) return;
    [
      ['editorTemplates', '.nsit-trigger:not(.nsit-buy-trigger):not(.nsit-calc-trigger):not(.nsit-admin-call-trigger)'],
      ['buyTemplate', '.nsit-buy-trigger'],
      ['calculator', '.nsit-calc-trigger'],
      ['adminCall', '.nsit-admin-call'],
    ].forEach(([key, selector]) => {
      const button = app.querySelector(selector);
      if (button) button.style.display = featureEnabled(key) ? '' : 'none';
    });
    app.querySelectorAll('.nsit-editor-segment').forEach((segment) => {
      const buttons = Array.from(segment.querySelectorAll('.nsit-trigger'));
      const visible = buttons.filter((button) => button.style.display !== 'none');
      buttons.forEach((button) => {
        button.classList.toggle('is-first-visible', button === visible[0]);
        button.classList.toggle('is-last-visible', button === visible[visible.length - 1]);
      });
    });
  }

  function compressValueCardBackground(file) {
    return new Promise((resolve, reject) => {
      if (!file?.type.startsWith('image/')) { reject(new Error('请选择图片文件')); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('背景图片读取失败'));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error('背景图片解析失败'));
        image.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 1200; canvas.height = 550;
          const context = canvas.getContext('2d');
          const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
          const width = image.width * scale; const height = image.height * scale;
          context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
          resolve(canvas.toDataURL('image/jpeg', .86));
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderPersonalization(app) {
    const settings = personalSettings();
    const personalTags = app.querySelector('[data-nsit-personal-tags]');
    const selected = new Set(app._nsitMachines?.[app._nsitActiveMachine]?.transferTags || []);
    const tagMarkup = (tag) => {
      const group = TRANSFER_TAG_GROUPS[tag] || 'extras';
      return `<label class="nsit-tag nsit-tag--${group}"><input type="checkbox" name="transferTags" value="${escapeHtml(tag)}"${TRANSFER_TAG_GROUPS[tag] ? ` data-tag-group="${TRANSFER_TAG_GROUPS[tag]}"` : ''}${selected.has(tag) ? ' checked' : ''}><span>${escapeHtml(tag)}</span></label>`;
    };
    if (personalTags) {
      const baseTags = new Set(Array.from(app.querySelectorAll('.nsit-tag-list > .nsit-tag input'), (input) => input.value));
      personalTags.innerHTML = settings.customTags
        .filter((tag) => !baseTags.has(tag))
        .map(tagMarkup).join('');
    }
  }

  function applyPersonalSettings(app) {
    const settings = personalSettings();
    const tg = app.querySelector('[name="tgContact"]');
    if (tg && settings.tgContact && !tg.value) tg.value = settings.tgContact;
    const postRemarks = app.querySelector('[name="postRemarks"]');
    if (postRemarks && settings.postRemarks && !postRemarks.value) postRemarks.value = settings.postRemarks;
    renderPersonalization(app);
  }

  function personalizationDialogMarkup() {
    const settings = personalSettings();
    const checkboxes = (options, selected, name) => options.map(([value, label]) => `<label><input type="checkbox" name="${name}" value="${value}"${selected.includes(value) ? ' checked' : ''}>${label}</label>`).join('');
    const presetTag = (tag) => {
      const group = TRANSFER_TAG_GROUPS[tag] || 'extras';
      return `<label class="nsit-tag nsit-tag--${group}"><input type="checkbox" name="presetTags" value="${escapeHtml(tag)}"${TRANSFER_TAG_GROUPS[tag] ? ` data-tag-group="${TRANSFER_TAG_GROUPS[tag]}"` : ''}${settings.presetTags.includes(tag) ? ' checked' : ''}><span>${escapeHtml(tag)}</span></label>`;
    };
    const customTag = (tag) => `<span class="nsit-custom-tag" data-nsit-custom-tag="${escapeHtml(tag)}">${escapeHtml(tag)}<button type="button" data-action="remove-custom-tag" aria-label="删除 ${escapeHtml(tag)}">×</button></span>`;
    const titleItem = (value) => {
      const label = TITLE_FIELD_OPTIONS.find(([key]) => key === value)?.[1] || value;
      return `<li data-nsit-title-field="${value}"><span>${escapeHtml(label)}</span><button type="button" data-action="add-title-field" aria-label="加入">＋</button><button type="button" data-action="remove-title-field" aria-label="移除">−</button><button type="button" data-action="move-title-field" data-direction="up" aria-label="上移">↑</button><button type="button" data-action="move-title-field" data-direction="down" aria-label="下移">↓</button></li>`;
    };
    const available = TITLE_FIELD_OPTIONS.map(([value]) => value).filter((value) => !settings.titleFields.includes(value));
    const titlePreview = settings.titleFields.map((value) => TITLE_FIELD_OPTIONS.find(([key]) => key === value)?.[1]).filter(Boolean).join(' · ') || '未选择字段';
    const valueCardStyle = VALUE_CARD_STYLES.map(([value, label]) => {
      const previewSource = value === 'custom' ? settings.customValueCardBackground : VALUE_CARD_BACKGROUNDS[value];
      const preview = previewSource ? `<img src="${previewSource}" alt="${escapeHtml(label)}主题预览">` : '<span class="nsit-value-card-custom-empty">上传背景图</span>';
      return `<label class="nsit-value-card-style"><input type="radio" name="valueCardStyle" value="${value}"${settings.valueCardStyle === value ? ' checked' : ''}><span class="nsit-value-card-style-preview">${preview}<strong>${escapeHtml(label)}</strong></span></label>`;
    }).join('');
    return `<form class="nsit-personalization-form" data-nsit-personalization-form><div class="nsit-personalization-content"><section><div class="nsit-setting-label"><h4>标签设置</h4><p>预置标签可设为新建单机默认勾选；自定义标签仅追加到主表单。</p></div><div class="nsit-tag-list nsit-personalization-tags">${PRESET_TRANSFER_TAGS.map(presetTag).join('')}<span class="nsit-custom-tag-list" data-nsit-custom-tag-list>${settings.customTags.map(customTag).join('')}</span><span class="nsit-custom-tag-entry"><input data-nsit-custom-tag-input placeholder="自定义标签"><button type="button" data-action="add-custom-tag">添加</button></span></div></section><section><div class="nsit-setting-label"><h4>标题字段和顺序</h4><p>左侧所有字段，右侧为已选字段；用按钮移动和排序。</p></div><div class="nsit-title-preview" data-nsit-title-preview>标题预览：${escapeHtml(titlePreview)}</div><div class="nsit-transfer-box"><ol class="nsit-title-field-order" data-nsit-title-field-available>${available.map(titleItem).join('')}</ol><ol class="nsit-title-field-order" data-nsit-title-field-order>${settings.titleFields.map(titleItem).join('')}</ol></div></section><section><div class="nsit-setting-label"><h4>TG 默认配置</h4><p>仅在当前 TG 字段为空时自动填入。</p></div><input name="tgContact" value="${escapeHtml(settings.tgContact)}" placeholder="@username 或 https://t.me/..." autocomplete="off"></section><section><div class="nsit-setting-label"><h4>整贴备注</h4><p>打开空表单时完整自动填入，已有备注不覆盖。</p></div><textarea name="postRemarks" rows="4" placeholder="例如：到期前可协助迁移\n不接受议价">${escapeHtml(settings.postRemarks)}</textarea></section><section><div class="nsit-setting-label"><h4>续费与价值展示</h4><p>仅控制生成内容中的展示，不影响表单填写。</p></div><div class="nsit-setting-checks">${checkboxes(RENEWAL_FIELD_OPTIONS, settings.renewalFields, 'renewalFields')}</div></section><section><div class="nsit-setting-label"><h4>剩余价值图片风格</h4><p>仅影响导出的单张剩余价值图片；自定义背景仅存本机浏览器。</p></div><div class="nsit-value-card-style-grid">${valueCardStyle}</div><label class="nsit-value-card-upload">自定义背景<input type="file" accept="image/*" data-nsit-custom-value-card-background><small>自动缩放压缩至 1200 × 550，上传后选择“自定义背景”即可使用。</small></label></section></div><footer><button type="button" data-action="close-personalization">取消</button><button type="submit" class="nsit-primary">保存配置</button></footer></form>`;
  }

  function refreshTitlePreview(app) {
    const preview = app.querySelector('[data-nsit-title-preview]');
    if (!preview) return;
    const fields = Array.from(app.querySelectorAll('[data-nsit-title-field-order] [data-nsit-title-field]'), (item) => item.querySelector('span')?.textContent).filter(Boolean);
    preview.textContent = `标题预览：${fields.join(' · ') || '未选择字段'}`;
  }

  function openPersonalization(app) {
    app.querySelector('[data-nsit-personalization-body]').innerHTML = personalizationDialogMarkup();
    app.classList.add('nsit-personalization-open');
    app.querySelector('.nsit-personalization-modal:not(.nsit-flag-modal)')?.setAttribute('aria-hidden', 'false');
  }

  function closePersonalization(app) {
    app.classList.remove('nsit-personalization-open');
    app.querySelector('.nsit-personalization-modal:not(.nsit-flag-modal)')?.setAttribute('aria-hidden', 'true');
  }

  function savePersonalizationForm(app) {
    const form = app.querySelector('[data-nsit-personalization-form]');
    if (!form) return;
    const titleFields = Array.from(form.querySelectorAll('[data-nsit-title-field-order] [data-nsit-title-field]'), (item) => item.dataset.nsitTitleField);
    const settings = {
      presetTags: Array.from(form.querySelectorAll('[name="presetTags"]:checked'), (input) => input.value),
      customTags: Array.from(form.querySelectorAll('[data-nsit-custom-tag]'), (item) => item.dataset.nsitCustomTag),
      titleFields,
      tgContact: form.elements.tgContact.value.trim(),
      postRemarks: form.elements.postRemarks.value.trim(),
      renewalFields: Array.from(form.querySelectorAll('[name="renewalFields"]:checked'), (input) => input.value),
      valueCardStyle: form.querySelector('[name="valueCardStyle"]:checked')?.value || 'stardew-spring',
      customValueCardBackground: form.dataset.nsitCustomValueCardBackground || personalSettings().customValueCardBackground,
    };
    savePersonalSettings(settings);
    const tg = app.querySelector('[name="tgContact"]');
    if (tg && settings.tgContact) tg.value = settings.tgContact;
    renderPersonalization(app);
    refreshTitle(app); saveDraft(app); saveActiveMachine(app);
    closePersonalization(app);
    setStatus(app, '个性化配置已保存到本地。');
  }

  function machineSnapshot(app) {
    const values = formValues(app);
    return { ...Object.fromEntries(MACHINE_FIELDS.map((name) => [name, values[name] || ''])), transferTags: values.transferTags };
  }

  function machineReady(machine) {
    return Boolean(machine.vendor?.trim() && machine.model?.trim());
  }

  function machineDisplay(machine) {
    const fullName = [machine.vendor, machine.model].filter(Boolean).join(' · ');
    return { fullName: fullName || '填写厂商和型号', model: machine.model || '未命名', logo: (machine.vendor || '?').trim().slice(0, 1).toUpperCase(), icon: VENDOR_ICONS[machine.vendor] || '' };
  }

  function saveActiveMachine(app) {
    if (!app._nsitMachines?.length) return;
    app._nsitMachines[app._nsitActiveMachine] = machineSnapshot(app);
  }

  function applyMachine(app, machine) {
    MACHINE_FIELDS.forEach((name) => {
      const control = app.querySelector(`[name="${CSS.escape(name)}"]`);
      if (control) control.value = machine[name] || MACHINE_FIELD_DEFAULTS[name] || '';
    });
    app.querySelectorAll('[name="transferTags"]').forEach((control) => { control.checked = (machine.transferTags || []).includes(control.value); });
    renderPersonalization(app);
    syncPriceFields(app); refreshCard(app); refreshPricePreview(app); refreshRemainingTrafficValidity(app); loadRate(app);
    syncInlineMachineCatalogState(app);
  }

  function renderMachineTabs(app) {
    const container = app.querySelector('[data-nsit-machine-tabs]');
    if (!container || !app._nsitMachines) return;
    container.innerHTML = app._nsitMachines.map((machine, index) => {
      const info = machineDisplay(machine);
      const active = index === app._nsitActiveMachine;
      const total = effectiveAskingPrice(machine, rateForValues(app, machine));
      const price = Number.isFinite(total) ? `¥${total.toFixed(2)}` : '待定价';
      const logo = info.icon ? `<img src="${escapeHtml(info.icon)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">${escapeHtml(info.logo)}` : escapeHtml(info.logo);
      return `<button type="button" class="nsit-machine-tab${active ? ' is-active' : ''}" data-machine-index="${index}" title="${escapeHtml(info.fullName)}"><small class="nsit-machine-index">#${index + 1}</small><i class="nsit-machine-logo">${logo}</i><span class="nsit-machine-name">${escapeHtml(info.model)}</span><small class="nsit-machine-meta">${escapeHtml(price)}</small></button>`;
    }).join('') + `<button type="button" class="nsit-machine-tab nsit-machine-add" data-action="add-machine"${machineReady(app._nsitMachines[app._nsitActiveMachine]) ? '' : ' disabled'}><i class="nsit-machine-logo">＋</i><span class="nsit-machine-name">添加单机</span></button><button type="button" class="nsit-machine-tab nsit-machine-registered" data-action="open-registered-machine-configs"><i class="nsit-machine-logo">🐔</i><span class="nsit-machine-name">已注册机器配置</span></button>`;
  }

  function initializeMachines(app) {
    const machine = machineSnapshot(app);
    const settings = personalSettings();
    if (!machine.transferTags.length) machine.transferTags = settings.presetTags;
    app._nsitMachines = [machine];
    app._nsitActiveMachine = 0;
    app.querySelectorAll('[name="transferTags"]').forEach((control) => { control.checked = machine.transferTags.includes(control.value); });
    renderPersonalization(app);
    renderMachineTabs(app);
  }

  function switchMachine(app, index) {
    if (index === app._nsitActiveMachine || !app._nsitMachines[index]) return;
    saveActiveMachine(app);
    app._nsitActiveMachine = index;
    applyMachine(app, app._nsitMachines[index]);
    renderMachineTabs(app);
  }

  function addMachine(app) {
    saveActiveMachine(app);
    if (!machineReady(app._nsitMachines[app._nsitActiveMachine])) return;
    const settings = personalSettings();
    app._nsitMachines.push({ currency: 'USD 美元', tradeDate: today(), transferTags: settings.presetTags });
    app._nsitActiveMachine = app._nsitMachines.length - 1;
    applyMachine(app, app._nsitMachines[app._nsitActiveMachine]);
    renderMachineTabs(app);
  }

  function removeActiveMachine(app) {
    if (!app._nsitMachines || app._nsitMachines.length < 2) return false;
    app._nsitMachines.splice(app._nsitActiveMachine, 1);
    app._nsitActiveMachine = Math.min(app._nsitActiveMachine, app._nsitMachines.length - 1);
    applyMachine(app, app._nsitMachines[app._nsitActiveMachine]);
    renderMachineTabs(app);
    refreshTitle(app);
    return true;
  }

  function parseDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
  }

  function differenceInDays(later, earlier) {
    return Math.max(0, Math.round((later.getTime() - earlier.getTime()) / 86400000));
  }

  function addMonths(date, months) {
    const result = new Date(date.getTime());
    const originalDay = result.getUTCDate();
    result.setUTCDate(1);
    result.setUTCMonth(result.getUTCMonth() + months);
    const endOfMonth = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
    result.setUTCDate(Math.min(originalDay, endOfMonth));
    return result;
  }

  // 剩余价值按周期折算：从到期日往前逐周期数，整周期记 1，最前面不足一个周期的按它所在周期的实际天数折算。
  // 周期边界统一从原到期日按整倍数回推，避免月末日期（如 3-31）逐次回推时被 2 月的 28 号带偏。
  function calculation(values) {
    const expiry = parseDate(values.expiryDate);
    const trade = parseDate(values.tradeDate);
    const amount = Number(values.renewalAmount);
    const months = CYCLE_MONTHS[values.renewalCycle];
    if (!expiry || !trade || !Number.isFinite(amount) || amount < 0 || !months) return null;
    const daysLeft = differenceInDays(expiry, trade);
    let cycles = 0;
    let end = expiry;
    let start = addMonths(expiry, -months);
    while (start.getTime() >= trade.getTime()) {
      end = start;
      cycles += 1;
      start = addMonths(expiry, -(cycles + 1) * months);
    }
    const partial = differenceInDays(end, trade) / differenceInDays(end, start);
    const cyclesLeft = cycles + partial;
    return { amount, daysLeft, cycles, partial, cyclesLeft, value: amount * cyclesLeft };
  }

  function cyclesLeftText(result) {
    return `${result.cyclesLeft.toFixed(2)} 个周期`;
  }

  function trafficMeasurement(value) {
    const match = String(value || '').trim().match(/^(\d+(?:\.\d+)?)\s*([gt])b?$/i);
    if (!match) return null;
    const amount = Number(match[1]);
    if (!Number.isFinite(amount) || amount < 0) return null;
    const unit = match[2].toUpperCase();
    return { amount, unit, gigabytes: amount * (unit === 'T' ? 1024 : 1) };
  }

  function trafficInGigabytes(value) {
    const measurement = trafficMeasurement(value);
    return measurement?.gigabytes ?? null;
  }

  function formatTrafficAmount(amount, unit) {
    const value = Math.round((Math.max(0, amount) + Number.EPSILON) * 100) / 100;
    return `${value}${unit}`;
  }

  function formatTrafficDisplay(value) {
    const gigabytes = trafficInGigabytes(value);
    if (gigabytes === null || gigabytes < 1024) return String(value || '');
    return formatTrafficAmount(gigabytes / 1024, 'T');
  }

  function trafficUsageFromRemaining(total, remainingTraffic) {
    const remaining = trafficInGigabytes(remainingTraffic);
    if (remaining === null) return 0;
    return Math.max(0, Math.min(total.gigabytes, total.gigabytes - remaining));
  }

  function updateTrafficUsageUi(app) {
    const total = trafficMeasurement(app.querySelector('[name="traffic"]')?.value);
    const trigger = app.querySelector('[data-nsit-remaining-traffic]');
    const tooltip = app.querySelector('[data-nsit-traffic-usage-tooltip]');
    const popover = app.querySelector('[data-nsit-traffic-usage-popover]');
    const usedInput = app.querySelector('[data-nsit-traffic-used]');
    const slider = app.querySelector('[data-nsit-traffic-used-slider]');
    const maximum = app.querySelector('[data-nsit-traffic-maximum]');
    const unit = app.querySelector('[data-nsit-traffic-used-unit]');
    const presets = app.querySelector('[data-nsit-traffic-usage-presets]');
    const remaining = app.querySelector('[name="remainingTraffic"]');
    if (!trigger || !remaining) return;
    trigger.disabled = !total;
    trigger.title = total ? '配置剩余流量' : '剩余流量配置，请先配置流量';
    if (tooltip) tooltip.title = trigger.title;
    if (!total) {
      popover.hidden = true;
      trigger.textContent = '剩余 ?';
      if (maximum) maximum.textContent = '—';
      return;
    }
    if (!String(remaining.value || '').trim() || trafficInGigabytes(remaining.value) > total.gigabytes) {
      remaining.value = formatTrafficAmount(total.gigabytes, 'G');
    }
    const used = trafficUsageFromRemaining(total, remaining.value);
    if (usedInput) { usedInput.max = String(total.gigabytes); usedInput.value = String(used); }
    if (slider) {
      slider.max = String(total.gigabytes); slider.step = '1'; slider.value = String(Math.round(used));
      slider.style.setProperty('--nsit-traffic-used-percent', `${total.gigabytes ? used / total.gigabytes * 100 : 0}%`);
    }
    if (unit) unit.textContent = 'G';
    if (maximum) maximum.textContent = app.querySelector('[name="traffic"]')?.value || '—';
    if (presets) {
      presets.innerHTML = [0, 25, 50, 75, 100].map((percent) => {
        const value = Math.round(total.gigabytes * percent / 100);
        return `<button type="button" data-nsit-traffic-used-preset="${value}">${percent}%</button>`;
      }).join('');
    }
    const configured = Boolean(String(remaining.value || '').trim());
    trigger.textContent = configured ? `剩余: ${formatTrafficDisplay(remaining.value)}` : '剩余 ?';
    trigger.title = configured ? '修改剩余流量' : '剩余流量配置，请先配置流量';
  }

  function setTrafficUsage(app, used) {
    const total = trafficMeasurement(app.querySelector('[name="traffic"]')?.value);
    const remaining = app.querySelector('[name="remainingTraffic"]');
    if (!total || !remaining) return;
    const normalizedUsed = Math.round(Math.max(0, Math.min(total.gigabytes, Number(used) || 0)) * 100) / 100;
    remaining.value = formatTrafficAmount(total.gigabytes - normalizedUsed, 'G');
    updateTrafficUsageUi(app);
  }

  function remainingTrafficError(machine) {
    if (!String(machine.remainingTraffic || '').trim()) return '';
    const remaining = trafficInGigabytes(machine.remainingTraffic);
    if (remaining === null) return '剩余流量请填写数量加单位，例如 500G 或 1T。';
    const total = trafficInGigabytes(machine.traffic);
    if (total === null) return '填写剩余流量时，流量也请填写数量加单位，例如 1T。';
    return remaining > total ? '剩余流量不能超过流量。' : '';
  }

  function refreshRemainingTrafficValidity(app) {
    const input = app.querySelector('[name="remainingTraffic"]');
    if (input) input.setCustomValidity(remainingTrafficError(formValues(app)));
    updateTrafficUsageUi(app);
  }

  function trafficDisplay(values) {
    if (!values.traffic) return '';
    return values.remainingTraffic ? `${values.traffic}（剩余：${formatTrafficDisplay(values.remainingTraffic)}）` : values.traffic;
  }

  function currencySymbol(currency) {
    return ({
      'CNY 人民币': '¥', 'USD 美元': '$', 'EUR 欧元': '€', 'GBP 英镑': '£',
      'JPY 日元': '¥', 'KRW 韩元': '₩', 'AUD 澳元': 'A$', 'HKD 港元': 'HK$',
      'TWD 新台币': 'NT$', 'CAD 加拿大元': 'C$', 'SGD 新加坡元': 'S$',
    })[currency] || '';
  }

  function currencyCode(currency) {
    return CURRENCY_CODES[currency] || '';
  }

  function rateFromCache(code) {
    if (code === 'CNY') return { rate: 1, updatedAt: Date.now() };
    try {
      const cached = JSON.parse(localStorage.getItem(RATE_CACHE_KEY) || '{}');
      const record = cached[code];
      return record && Number.isFinite(record.rate) ? record : null;
    } catch (_) {
      return null;
    }
  }

  function saveRateToCache(code, rate) {
    try {
      const cached = JSON.parse(localStorage.getItem(RATE_CACHE_KEY) || '{}');
      cached[code] = { rate, updatedAt: Date.now() };
      localStorage.setItem(RATE_CACHE_KEY, JSON.stringify(cached));
    } catch (_) { /* 缓存失败时仍可使用当前汇率 */ }
  }

  function cachedRate(app, code) {
    return code ? app._nsitRates?.[code] || rateFromCache(code) : null;
  }

  function rememberRate(app, code, record) {
    app._nsitRates = { ...(app._nsitRates || {}), [code]: record };
    if (record?.table) app._nsitRateTable = record.table;
    return record;
  }

  async function fetchRate(code) {
    const response = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(code)}`);
    const data = await response.json();
    const rate = Number(data?.rates?.CNY);
    if (!response.ok || !Number.isFinite(rate) || rate <= 0) throw new Error('invalid rate');
    saveRateToCache(code, rate);
    // 同一份响应就是一张完整汇率表（base 币种兑所有币种），存下来给计算器算任意币种的交叉汇率。
    const table = { base: data.base_code || code, rates: data.rates, updatedAt: Date.now() };
    saveRateTable(table);
    return { rate, updatedAt: Date.now(), table };
  }

  function rateTableFromCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(RATE_TABLE_KEY) || 'null');
      return cached?.rates && cached.updatedAt ? cached : null;
    } catch (_) {
      return null;
    }
  }

  function saveRateTable(table) {
    try { localStorage.setItem(RATE_TABLE_KEY, JSON.stringify(table)); } catch (_) { /* 缓存失败时仍可使用当前汇率 */ }
  }

  function rateTable(app) {
    return app._nsitRateTable || rateTableFromCache();
  }

  // 交叉汇率与基准币种无关：任何一张表都能算 A→B = rate[B] / rate[A]。
  function crossRate(table, from, to) {
    if (!table || !from || !to) return null;
    const fromRate = Number(table.rates[from]);
    const toRate = Number(table.rates[to]);
    if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || fromRate <= 0) return null;
    return toRate / fromRate;
  }

  function activeRate(app) {
    const code = currencyCode(formValues(app).currency);
    return cachedRate(app, code);
  }

  function rateForValues(app, values) {
    return cachedRate(app, currencyCode(values.currency));
  }

  function refreshRateDisplay(app, message = '') {
    const values = formValues(app);
    const code = currencyCode(values.currency);
    const target = app.querySelector('[data-nsit-rate]');
    if (!code) { target.textContent = '选择币种后加载'; return; }
    const record = activeRate(app);
    if (!record) { target.textContent = message || '汇率未加载'; return; }
    target.textContent = code === 'CNY' ? '1 CNY = 1.0000' : `1 ${code} = ${record.rate.toFixed(4)}`;
  }

  async function loadRate(app, force = false) {
    const code = currencyCode(formValues(app).currency);
    if (!code) return;
    const cached = rateFromCache(code);
    if (!force && cached && Date.now() - cached.updatedAt < 3600000) {
      app._nsitRates = { ...(app._nsitRates || {}), [code]: cached };
      refreshRateDisplay(app);
      refreshCard(app); refreshPricePreview(app); refreshTitle(app);
      return;
    }
    if (code === 'CNY') {
      const record = { rate: 1, updatedAt: Date.now() };
      app._nsitRates = { ...(app._nsitRates || {}), [code]: record };
      refreshRateDisplay(app);
      refreshCard(app); refreshPricePreview(app); refreshTitle(app);
      return;
    }
    refreshRateDisplay(app, '正在加载…');
    try {
      rememberRate(app, code, await fetchRate(code));
      refreshRateDisplay(app);
    } catch (_) {
      refreshRateDisplay(app, '汇率加载失败');
    }
    refreshCard(app); refreshPricePreview(app); refreshTitle(app);
  }

  /* 剩余价值 / 汇率计算器 ------------------------------------------------------
   * 回帖、私信里的轻量工具：左侧算剩余价值、右侧换算汇率，两块各自回填编辑器，
   * 不复用出鸡模板表单，避免和主表单字段互相干扰。汇率与主表单共用一份缓存。
   * ------------------------------------------------------------------------- */

  function calcValues(app) {
    const read = (name) => app.querySelector(`.nsit-calc-modal [name="${name}"]`)?.value.trim() || '';
    return {
      renewalAmount: read('calcRenewalAmount'),
      currency: read('calcCurrency'),
      renewalCycle: read('calcRenewalCycle'),
      expiryDate: read('calcExpiryDate'),
      tradeDate: read('calcTradeDate'),
      askingPremium: read('calcAskingPremium'),
      askingPrice: read('calcAskingPrice'),
    };
  }

  function calcCurrencyCode(label) {
    return CALC_CURRENCIES[label] || '';
  }

  function calcTargetInputs(app) {
    return Array.from(app.querySelectorAll('.nsit-calc-modal [data-nsit-calc-target-input]'));
  }

  function calcAmountInputs(app) {
    return Array.from(app.querySelectorAll('.nsit-calc-modal [data-nsit-calc-amount]'));
  }

  // 对照表是联动的：最后输入金额的那一行就是基准行，其他行按它换算。
  function calcBaseIndex(app) {
    const count = calcAmountInputs(app).length;
    if (!count) return -1;
    const index = Number.isInteger(app._nsitCalcBase) ? app._nsitCalcBase : 0;
    return Math.min(Math.max(index, 0), count - 1);
  }

  function calcBaseCurrency(app) {
    const index = calcBaseIndex(app);
    return index < 0 ? '' : calcCurrencyCode(calcTargetInputs(app)[index]?.value || '');
  }

  function addCalcTarget(app) {
    const container = app.querySelector('[data-nsit-calc-rates]');
    if (!container) return;
    const used = new Set(calcTargetInputs(app).map((input) => input.value));
    const labels = Object.keys(CALC_CURRENCIES);
    const base = calcBaseCurrency(app);
    const next = labels.find((label) => !used.has(label) && label !== base) || labels.find((label) => !used.has(label)) || labels[0];
    container.insertAdjacentHTML('beforeend', calcTargetRowMarkup(next));
    refreshCalc(app);
  }

  function removeCalcTarget(app, button) {
    const row = button?.closest('.nsit-calc-rate-row');
    const inputs = calcTargetInputs(app);
    if (!row || inputs.length <= 1) return;
    const index = inputs.indexOf(row.querySelector('[data-nsit-calc-target-input]'));
    row.remove();
    // 删掉的是基准行时回到第一行，否则基准索引跟着前移。
    if (app._nsitCalcBase === index) app._nsitCalcBase = 0;
    else if (app._nsitCalcBase > index) app._nsitCalcBase -= 1;
    refreshCalc(app);
  }

  function setCalcStatus(app, message) {
    const target = app.querySelector('[data-nsit-calc-status]');
    if (target) target.textContent = message;
  }

  async function fetchRateTable() {
    const record = await fetchRate('USD');
    if (!record.table) throw new Error('invalid rate table');
    return record.table;
  }

  function ensureRateTable(app, force = false) {
    const cached = rateTable(app);
    if (!force && cached && Date.now() - cached.updatedAt < 3600000) {
      app._nsitRateTable = cached;
      refreshCalc(app);
      return;
    }
    if (app._nsitCalcRatePending) return;
    app._nsitCalcRatePending = true;
    app._nsitCalcRateFailed = false;
    fetchRateTable()
      .then((table) => { app._nsitRateTable = table; })
      .catch(() => { app._nsitCalcRateFailed = true; })
      .finally(() => { app._nsitCalcRatePending = false; refreshCalc(app); });
    refreshCalc(app);
  }

  function calcRateText(app, from, rate, to = 'CNY') {
    if (!from) return '选择币种后加载';
    if (Number.isFinite(rate)) return `1 ${from} = ${rate.toFixed(4)} ${to}`;
    return app._nsitCalcRateFailed ? '汇率加载失败' : '汇率加载中…';
  }

  function calcRemainingState(app) {
    const values = calcValues(app);
    const code = calcCurrencyCode(values.currency);
    const rate = crossRate(rateTable(app), code, 'CNY');
    const result = values.renewalAmount ? calculation({ ...values }) : null;
    // 回本计算默认取续费价格（金额 + 币种 + 周期）；用户手动改过就不再覆盖，清空即不参与计算与回填。
    const field = app.querySelector('.nsit-calc-modal [name="calcPaybackPrice"]');
    const paybackCurrency = app.querySelector('.nsit-calc-modal [name="calcPaybackCurrency"]');
    const paybackCycle = app.querySelector('.nsit-calc-modal [name="calcPaybackCycle"]');
    if (field && paybackCurrency && paybackCycle && !field.dataset.nsitTouched) {
      if (values.renewalAmount && field.value !== values.renewalAmount) field.value = values.renewalAmount;
      if (values.currency && paybackCurrency.value !== values.currency) paybackCurrency.value = values.currency;
      if (values.renewalCycle && paybackCycle.value !== values.renewalCycle) paybackCycle.value = values.renewalCycle;
    }
    // 回本计算可以选币种，内部一律折算成人民币再和剩余价值 / 预出价格比
    const paybackCny = parsePrice(field?.value || '') * crossRate(rateTable(app), calcCurrencyCode(paybackCurrency?.value || ''), 'CNY');
    return {
      values, code, rate, result,
      remaining: result && Number.isFinite(rate) ? result.value * rate : null,
      paybackPrice: paybackCny,
      paybackCycle: paybackCycle?.value.trim() || '',
    };
  }

  // 回本：以「回本价格」（默认取续费金额折人民币）为投入，看按预出价格卖出后收回了多少成本。
  // 用户改过回本价格（金额或币种）之后就不再跟随续费价格；清空则整块不参与计算与回填。
  function markCalcPaybackTouched(app, target) {
    if (!target.matches('[name="calcPaybackPrice"], [name="calcPaybackCurrency"], [name="calcPaybackCycle"]')) return;
    const field = app.querySelector('.nsit-calc-modal [name="calcPaybackPrice"]');
    if (field) field.dataset.nsitTouched = '1';
  }

  function refreshCalcPayback(app, state) {
    const result = app.querySelector('[data-nsit-calc-payback-result]');
    const verdict = app.querySelector('[data-nsit-calc-payback-verdict]');
    const detail = app.querySelector('[data-nsit-calc-payback-detail]');
    if (!verdict) return;
    const summary = paybackSummary(state);
    verdict.textContent = summary.verdict;
    if (detail) detail.textContent = summary.detail;
    if (result) { if (summary.tone) result.dataset.state = summary.tone; else delete result.dataset.state; }
  }

  // 周期按 365 天 / 12 个月折算成天数，用来把回本计算的价格摊到每天。
  function cycleDaysOf(cycle) {
    const months = CYCLE_MONTHS[String(cycle || '').trim()];
    return months ? months * 365 / 12 : 0;
  }

  // 公式里的成本按周期说（年付 = 每年、月付 = 每月），不摊到天。
  function paybackCycleLabel(cycle) {
    const text = String(cycle || '').trim();
    return text ? `每${text.replace(/付$/, '')}` : '';
  }

  // 回本计算的价格摊到每天 = 每天成本；预出价高出剩余价值的那部分（溢价）要赚多少天。
  function paybackPerDay(state) {
    const days = cycleDaysOf(state.paybackCycle);
    return days > 0 ? state.paybackPrice / days : NaN;
  }

  function paybackDays(state, perDay) {
    if (!Number.isFinite(perDay) || perDay <= 0) return NaN;
    const base = paybackBase(state);
    return Number.isFinite(base.amount) ? base.amount / perDay : NaN;
  }

  // 回本要赚回来的那笔钱：有预出总价就用总价，只填了溢价就用「溢价 + 剩余价值」折成总价；
  // 剩余价值算不出来时（比如没填到期日期），退回用填的预出溢价。
  function paybackBase(state) {
    const { values, remaining } = state;
    const askingPrice = parsePrice(values.askingPrice);
    if (Number.isFinite(askingPrice)) return { amount: askingPrice, label: '总价' };
    const premium = parsePrice(values.askingPremium);
    if (Number.isFinite(premium) && Number.isFinite(remaining)) return { amount: premium + remaining, label: '总价' };
    return { amount: premium, label: '溢价' };
  }

  // 回本周期不按天报：不足一年按月，超过一年按年。
  function paybackDurationText(days) {
    const round = (value, unit) => `${String(value.toFixed(1)).replace(/\.0$/, '')} ${unit}`;
    return days < 365 ? round(days / 30, '个月') : round(days / 365, '年');
  }

  function paybackSummary(state) {
    const price = state.paybackPrice;
    if (!Number.isFinite(price) || price <= 0) return { verdict: '—', detail: '回本计算默认为续费价格' };
    const perDay = paybackPerDay(state);
    const costText = `${paybackCycleLabel(state.paybackCycle)} ¥${price.toFixed(2)}`;
    if (!Number.isFinite(perDay)) return { verdict: `回本价 ¥${price.toFixed(2)}`, detail: '选择周期后可算回本' };
    const days = paybackDays(state, perDay);
    if (!Number.isFinite(days)) return { verdict: `回本价 ¥${price.toFixed(2)}`, detail: `${costText} · 填预出价格后可看回本` };
    const base = paybackBase(state);
    if (days <= 0) return { verdict: '不用回本', detail: `${costText} · 预出价是 0`, tone: 'done' };
    return { verdict: `约 ${paybackDurationText(days)}回本`, detail: `${base.label} ¥${base.amount.toFixed(2)} ÷ ${costText}` };
  }

  // 回填里的「回本周期」一行：周期 + 算式。算不出周期时（没填回本计算 / 没填预出价 / 没有溢价）不写。
  function paybackLine(state) {
    const perDay = paybackPerDay(state);
    const days = paybackDays(state, perDay);
    if (!Number.isFinite(days) || days <= 0) return '';
    const base = paybackBase(state);
    const costText = `${paybackCycleLabel(state.paybackCycle)} ¥${state.paybackPrice.toFixed(2)}`;
    return `- 回本周期：${paybackDurationText(days)}（${base.label} ¥${base.amount.toFixed(2)} ÷ ${costText}）`;
  }

  // 卡片最底下那行回本周期：结果 + 算式，算不出来就整行不画。
  function paybackCardState(state) {
    const days = paybackDays(state, paybackPerDay(state));
    if (!Number.isFinite(days) || days <= 0) return null;
    const base = paybackBase(state);
    return {
      result: `${paybackDurationText(days)}回本`,
      detail: `${base.label} ¥${base.amount.toFixed(2)} ÷ ${paybackCycleLabel(state.paybackCycle)} ¥${state.paybackPrice.toFixed(2)}`,
    };
  }

  // 卡片上的圆标：价格预览用 ¥ 字，回本周期用钟表指针，位置和大小跟价格预览的图标对齐。
  function drawClockBadge(context, cx, cy, radius, { fill, line, hand }) {
    context.beginPath(); context.arc(cx, cy, radius, 0, Math.PI * 2);
    if (fill) { context.fillStyle = fill; context.fill(); }
    if (line) { context.strokeStyle = line; context.lineWidth = 2; context.stroke(); }
    if (hand) {
      context.beginPath();
      context.moveTo(cx, cy - radius * 0.48);
      context.lineTo(cx, cy);
      context.lineTo(cx + radius * 0.44, cy + radius * 0.26);
      context.strokeStyle = hand; context.lineWidth = Math.max(1.4, radius / 9);
      context.lineCap = 'round'; context.stroke(); context.lineCap = 'butt';
    }
    context.textAlign = 'left';
  }

  // 卡片上的回本周期：和价格预览一样单独一个框，左侧图标 + 「回本周期 + 结果」，公式靠右。
  // 框和图标交给各卡片风格画（配色跟它们自己的价格预览对齐），这里只管文字排版。
  function drawPaybackBox(context, payback, { box, icon, x, y, width, height, baseline, labelFont, resultFont, detailFont, labelColor, resultColor, detailColor, padding = 14, iconWidth = 0 }) {
    if (box) box(context, x, y, width, height);
    if (icon) icon(context, x + padding + 15, y + height / 2);
    const labelX = x + padding + iconWidth;
    context.textAlign = 'left';
    context.font = labelFont; context.fillStyle = labelColor;
    const label = '回本周期';
    context.fillText(label, labelX, baseline);
    // 先按标签字体量宽度，再切到结果字体去画；否则会拿结果的大字号量标签，多出一段空隙。
    const labelWidth = context.measureText(label).width;
    context.font = resultFont; context.fillStyle = resultColor;
    context.fillText(payback.result, labelX + labelWidth + 9, baseline);
    context.textAlign = 'right';
    context.font = detailFont; context.fillStyle = detailColor;
    context.fillText(payback.detail, x + width - padding, baseline);
    context.textAlign = 'left';
  }

  // 回填文本照搬出鸡模板「续费与价值」那一段的结构；预出价格、溢价都可有可无。
  // 勾了「回填图片」时把上传好的剩余价值卡片接在整段后面。
  function remainingValueText(state, cardMarkdown = '') {
    const { values, code, rate, result, remaining } = state;
    // 剩余价值算不出来时（比如没填到期日期），回本周期算得出来的话就单独回填这一行
    if (!result || !Number.isFinite(remaining)) {
      const only = paybackLine(state);
      const block = [only, cardMarkdown].filter(Boolean).join('\n\n');
      return block ? `## 续费与价值\n${block}` : '';
    }
    const symbol = currencySymbol(values.currency);
    const renewal = [
      values.renewalAmount ? `${symbol}${formatAmount(values.renewalAmount)}（${values.currency}）` : '',
      values.renewalCycle,
    ].filter(Boolean).join(' / ');
    const detail = code === 'CNY'
      ? `（剩余 ${result.daysLeft} 天，${cyclesLeftText(result)}）`
      : ` = ${symbol}${result.value.toFixed(2)} × ${rate.toFixed(4)}（剩余 ${result.daysLeft} 天，${cyclesLeftText(result)}）`;
    const lines = [
      renewal ? `- 续费金额 / 周期：${renewal}` : '',
      values.expiryDate ? `- 到期日期：${values.expiryDate}` : '',
      values.tradeDate ? `- 交易日期：${values.tradeDate}` : '',
      `- 剩余价值：¥${remaining.toFixed(2)}${detail}`,
    ].filter(Boolean);
    const askingPrice = effectiveCalcAskingPrice(values, remaining);
    if (Number.isFinite(askingPrice)) lines.push(`- 预出价格：¥${askingPrice.toFixed(2)}（${priceVerdict(askingPrice, parsePrice(values.askingPremium), remaining)}）`);
    // 回本周期永远排在最后一行，接在预出价格后面。
    const payback = paybackLine(state);
    if (payback) lines.push(payback);
    return `## 续费与价值\n${[lines.join('\n'), cardMarkdown].filter(Boolean).join('\n\n')}`;
  }

  function refreshCalcRemaining(app, state) {
    const { values, code, rate, result, remaining } = state;
    const amount = app.querySelector('[data-nsit-calc-remaining-amount]');
    const days = app.querySelector('[data-nsit-calc-remaining-days]');
    const cycles = app.querySelector('[data-nsit-calc-remaining-cycles]');
    const rateLine = app.querySelector('[data-nsit-calc-remaining-rate]');
    const progressTrack = app.querySelector('.nsit-calc-progress');
    const progress = app.querySelector('[data-nsit-calc-remaining-progress]');
    const preview = app.querySelector('[data-nsit-calc-price-preview]');
    const insert = app.querySelector('[data-nsit-calc-remaining-insert]');
    const button = app.querySelector('[data-action="fill-calc-remaining"]');
    const cardToggle = app.querySelector('.nsit-calc-modal [name="calcGenerateCard"]');
    if (rateLine) rateLine.textContent = calcRateText(app, code, rate);
    if (amount) amount.textContent = Number.isFinite(remaining) ? remaining.toFixed(2) : '—';
    if (days) days.textContent = result ? `剩余 ${result.daysLeft} 天` : '剩余 ? 天';
    if (cycles) cycles.textContent = result ? cyclesLeftText(result) : '剩余周期 ?';
    if (progress) progress.style.width = result ? `${Math.min(100, result.cyclesLeft * 100)}%` : '0%';
    if (progressTrack) progressTrack.hidden = !result;
    if (preview) renderPricePreview(preview, effectiveCalcAskingPrice(values, remaining), parsePrice(values.askingPremium), remaining, '预出价格可留空');
    refreshCalcPayback(app, state);
    const text = remainingValueText(state);
    if (insert) insert.textContent = text || '—';
    if (button) button.disabled = !text;
    // 图片卡片要有算得出来的剩余价值和汇率才能画，缺数据时先禁用（保留用户的勾选状态）。
    if (cardToggle) cardToggle.disabled = !(result && Number.isFinite(remaining) && Number.isFinite(rate));
  }

  function effectiveCalcAskingPrice(values, remaining) {
    const askingPrice = parsePrice(values.askingPrice);
    if (Number.isFinite(askingPrice)) return askingPrice;
    const premium = parsePrice(values.askingPremium);
    return Number.isFinite(premium) && Number.isFinite(remaining) ? remaining + premium : NaN;
  }

  // 对照表：每行一个币种，任意一行填了金额就以它为准换算其他行。
  function calcConvertRows(app) {
    const table = rateTable(app);
    const amounts = calcAmountInputs(app);
    const codes = calcTargetInputs(app).map((input) => calcCurrencyCode(input.value));
    const baseIndex = calcBaseIndex(app);
    const baseCode = codes[baseIndex] || '';
    const value = parsePrice(amounts[baseIndex]?.value);
    const ready = Boolean(baseCode) && Number.isFinite(value);
    return {
      codes,
      baseIndex,
      baseCode,
      amount: value,
      ready,
      rates: codes.map((code) => crossRate(table, baseCode, code)),
    };
  }

  function refreshCalcConvert(app) {
    const { codes, baseIndex, baseCode, amount, ready, rates } = calcConvertRows(app);
    const rows = Array.from(app.querySelectorAll('.nsit-calc-modal .nsit-calc-rate-row'));
    rows.forEach((row, index) => {
      const rate = rates[index];
      const input = row.querySelector('[data-nsit-calc-amount]');
      const line = row.querySelector('[data-nsit-calc-rate-line]');
      // 基准行保留用户输入，其他行只做展示，写值时不派发事件以免递归。
      const value = index === baseIndex || !ready || !Number.isFinite(rate) ? (index === baseIndex ? input?.value : '') : (amount * rate).toFixed(2);
      if (input && input.value !== value) input.value = value;
      if (line) line.textContent = !codes[index] || !baseCode ? '' : index === baseIndex ? '基准' : calcRateText(app, baseCode, rate, codes[index]);
    });
    const insert = app.querySelector('[data-nsit-calc-convert-insert]');
    const button = app.querySelector('[data-action="fill-calc-convert"]');
    const text = ready ? calcConvertText({ codes, baseIndex, baseCode, amount, rates }) : '';
    if (insert) insert.textContent = text || '—';
    if (button) button.disabled = !text;
  }

  function calcConvertText({ codes, baseIndex, baseCode, amount, rates }) {
    const parts = codes
      .map((code, index) => (index !== baseIndex && code && Number.isFinite(rates[index]) ? `${(amount * rates[index]).toFixed(2)} ${code}` : ''))
      .filter(Boolean);
    return parts.length ? `${Number.isInteger(amount) ? amount : amount.toFixed(2)} ${baseCode} ≈ ${parts.join(' / ')}` : '';
  }

  function refreshCalc(app) {
    if (!app.querySelector('.nsit-calc-modal')) return;
    syncCalcPriceFields(app);
    refreshCalcRemaining(app, calcRemainingState(app));
    refreshCalcConvert(app);
  }

  // 预出总价和预出溢价互斥（和出鸡模板一致）：两个都填就清掉溢价；
  // 填了其中一个，另一个就置灰不能再填。两个都留空仍然允许。
  function syncCalcPriceFields(app) {
    const asking = app.querySelector('.nsit-calc-modal [name="calcAskingPrice"]');
    const premium = app.querySelector('.nsit-calc-modal [name="calcAskingPremium"]');
    if (!asking || !premium) return;
    const hasAsking = Number.isFinite(parsePrice(asking.value));
    const hasPremium = Number.isFinite(parsePrice(premium.value));
    if (hasAsking && hasPremium) premium.value = '';
    asking.disabled = !hasAsking && hasPremium;
    premium.disabled = hasAsking;
  }

  async function fillCalcRemaining(app) {
    const state = calcRemainingState(app);
    const toggle = app.querySelector('.nsit-calc-modal [name="calcGenerateCard"]');
    // 勾了「回填图片」就先按当前数据生成剩余价值卡片并上传，拿到图片链接再一起回填。
    const wantsCard = Boolean(toggle?.checked) && !toggle.disabled;
    const text = remainingValueText(state);
    if (!text && !wantsCard) return;
    let card = '';
    if (wantsCard) {
      const button = app.querySelector('[data-action="fill-calc-remaining"]');
      if (button) button.disabled = true;
      // 上传期间用和出鸡一样的遮罩 loading，不再走底部状态栏文案。
      setCalcGenerating(app, true);
      try {
        card = await uploadValueCard(state.values, app, { rate: state.rate }, paybackCardState(state));
      } catch (error) {
        setCalcGenerating(app, false);
        setCalcStatus(app, `图片生成失败：${error?.message || '未知错误'}；取消勾选「回填图片」可只回填文字。`);
        refreshCalcRemaining(app, calcRemainingState(app));
        return;
      }
      setCalcGenerating(app, false);
    }
    const content = remainingValueText(state, card);
    if (!content) return;
    // 回填成功就直接关掉弹窗；只有找不到编辑器这种异常才留在弹窗里提示。
    if (insertEditorText(app, content)) closeCalcModal(app);
    else setCalcStatus(app, '未找到 NodeSeek 正文编辑器，请刷新页面后重试。');
  }

  function fillCalcConvert(app) {
    const state = calcConvertRows(app);
    const text = state.ready ? calcConvertText(state) : '';
    if (!text) return;
    if (insertEditorText(app, text)) closeCalcModal(app);
    else setCalcStatus(app, '未找到 NodeSeek 正文编辑器，请刷新页面后重试。');
  }

  function refreshCard(app) {
    const values = formValues(app);
    const result = calculation(values);
    const rate = activeRate(app);
    const amountCny = app.querySelector('[data-nsit-amount-cny]');
    const output = app.querySelector('[data-nsit-value-output]');
    const days = app.querySelector('[data-days]');
    const cycles = app.querySelector('[data-cycles]');
    const progress = app.querySelector('[data-progress]');
    const progressTrack = app.querySelector('.nsit-title-progress');
    const amount = parsePrice(values.renewalAmount);
    amountCny.textContent = Number.isFinite(amount) && rate ? `≈ ¥${(amount * rate.rate).toFixed(2)}` : '≈ ¥ ?';
    if (!result) {
      output.innerHTML = '<small>¥</small>0.00';
      days.textContent = '剩余 ? 天'; cycles.textContent = '剩余周期 ?'; progress.style.width = '0%'; progressTrack.hidden = true; progressTrack.classList.remove('is-visible');
      return;
    }
    output.innerHTML = rate ? `<small>¥</small>${(result.value * rate.rate).toFixed(2)}` : '<small>¥</small>—';
    days.textContent = `剩余 ${result.daysLeft} 天`; cycles.textContent = cyclesLeftText(result); progress.style.width = `${Math.min(100, result.cyclesLeft * 100)}%`;
    const wasHidden = progressTrack.hidden;
    progressTrack.hidden = false;
    if (wasHidden) { progressTrack.classList.remove('is-visible'); void progressTrack.offsetWidth; progressTrack.classList.add('is-visible'); }
  }

  function parsePrice(value) {
    const matched = String(value || '').replace(/,/g, '').match(/\d+(?:\.\d+)?/);
    return matched ? Number(matched[0]) : NaN;
  }

  function effectiveAskingPrice(values, rate) {
    const askingPrice = parsePrice(values.askingPrice);
    if (Number.isFinite(askingPrice)) return askingPrice;
    const premium = parsePrice(values.askingPremium);
    const result = calculation(values);
    return Number.isFinite(premium) && result && rate ? result.value * rate.rate + premium : NaN;
  }

  function syncPriceFields(app) {
    const asking = app.querySelector('[name="askingPrice"]');
    const premium = app.querySelector('[name="askingPremium"]');
    const hasAsking = Number.isFinite(parsePrice(asking.value));
    const hasPremium = Number.isFinite(parsePrice(premium.value));
    if (hasAsking && hasPremium) premium.value = '';
    asking.disabled = !hasAsking && hasPremium;
    premium.disabled = hasAsking;
  }

  function formatPrice(value, symbol) {
    return `${symbol}${value.toFixed(2)}`;
  }

  function formatAmount(value) {
    const amount = parsePrice(value);
    return Number.isFinite(amount) ? amount.toFixed(2) : '';
  }

  function formatPreviewOperand(value) {
    return Number(value).toFixed(2);
  }

  function setPricePreview(preview, state, html) {
    if (!preview) return;
    if (preview.dataset.previewHtml === html && preview.dataset.priceState === state) return;
    preview.dataset.priceState = state;
    preview.dataset.previewHtml = html;
    preview.innerHTML = '';
    const content = document.createElement('span');
    content.className = 'nsit-price-typing';
    content.innerHTML = html;
    preview.append(content);
  }

  // 剩余价值 + 预出价格的结论。出鸡模板和回帖/私信计算器共用这一套口径。
  // emptyText 区分两处口径：出鸡模板要求填价格，计算器允许预出价格和溢价同时为空。
  function renderPricePreview(preview, askingPrice, premium, remainingCny, emptyText = '填写预出价格或预出溢价后显示价格预览') {
    const symbol = '¥';
    if (!Number.isFinite(askingPrice) || askingPrice < 0) {
      setPricePreview(preview, 'neutral', emptyText);
      return;
    }
    if (Number.isFinite(premium)) {
      if (!Number.isFinite(remainingCny) || remainingCny === 0) setPricePreview(preview, 'premium', `<b>溢价 ${formatPrice(premium, symbol)}</b>`);
      else setPricePreview(preview, 'premium', `<span>${formatPreviewOperand(premium)} + ${formatPreviewOperand(remainingCny)} =</span><b>总价 ${formatPrice(askingPrice, symbol)}</b>`);
      return;
    }
    if (!Number.isFinite(remainingCny) || remainingCny === 0) {
      setPricePreview(preview, 'premium', `<span>溢价</span><b>${formatPrice(askingPrice, symbol)}</b>`);
      return;
    }
    if (askingPrice > remainingCny) {
      setPricePreview(preview, 'premium', `<span>${formatPreviewOperand(askingPrice)} − ${formatPreviewOperand(remainingCny)} =</span><b>溢价 ${formatPrice(askingPrice - remainingCny, symbol)}</b>`);
      return;
    }
    if (askingPrice === remainingCny) {
      setPricePreview(preview, 'fair', '<b>剩余价值出</b>');
      return;
    }
    setPricePreview(preview, 'fair', `<span>${formatPreviewOperand(askingPrice)} ÷ ${formatPreviewOperand(remainingCny)} =</span><b>${(askingPrice / remainingCny * 10).toFixed(1)} 折</b>`);
  }

  function refreshPricePreview(app) {
    const values = formValues(app);
    const rate = activeRate(app);
    const result = calculation(values);
    renderPricePreview(
      app.querySelector('[data-nsit-price-preview]'),
      effectiveAskingPrice(values, rate),
      parsePrice(values.askingPremium),
      result && rate ? result.value * rate.rate : null,
    );
  }

  function createStardewValueCard(values, rate, result, askingPrice, style, payback = null) {
    const cardWidth = 600;
    const cardHeight = 275;
    // 有回本周期时卡片往下接两行，卡片本身的内容位置不动。
    const extra = payback ? 52 : 0;
    const canvas = document.createElement('canvas');
    canvas.width = cardWidth * 2; canvas.height = (cardHeight + extra) * 2;
    const background = new Image();
    const seasonName = { 'stardew-spring': '春', 'stardew-summer': '夏', 'stardew-autumn': '秋', 'stardew-winter': '冬' }[style] || '春';
    const accent = { 'stardew-spring': '#519b48', 'stardew-summer': '#d78d25', 'stardew-autumn': '#b65524', 'stardew-winter': '#5194bd' }[style] || '#519b48';
    const roundedBox = (context, x, y, width, height, radius, fill, stroke = '') => {
      context.beginPath();
      context.roundRect(x, y, width, height, radius);
      if (fill) { context.fillStyle = fill; context.fill(); }
      if (stroke) { context.strokeStyle = stroke; context.lineWidth = 2; context.stroke(); }
    };
    const text = (context, value, x, y, font, color, align = 'left') => {
      context.font = font;
      context.fillStyle = color;
      context.textAlign = align;
      context.fillText(value, x, y);
    };
    return new Promise((resolve, reject) => {
      background.onload = () => {
        const context = canvas.getContext('2d');
        context.scale(2, 2);
        const sans = '-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
        const cny = result.value * rate.rate;
        const renewal = `${currencySymbol(values.currency)}${formatAmount(values.renewalAmount)} / ${values.renewalCycle || '—'}`;
        const rateText = values.currency === 'CNY' ? '今日汇率 · 人民币' : `今日汇率 · ${rate.rate.toFixed(4)}`;
        const dateText = `${seasonName} · ${values.tradeDate || '—'}`;
        const progressText = `${result.daysLeft} 天 · ${cyclesLeftText(result)}`;
        const filledPixels = Math.max(0, Math.min(10, Math.round(Math.min(100, result.cyclesLeft * 100) / 10)));
        context.drawImage(background, 0, 0, cardWidth, cardHeight + extra);
        context.beginPath(); context.roundRect(1.5, 1.5, 597, 272 + extra, 5); context.strokeStyle = '#714321'; context.lineWidth = 3; context.stroke();
        roundedBox(context, 17, 13, 566, 249 + extra, 5, 'rgba(255,243,210,.94)', '#70451f');
        context.beginPath(); context.roundRect(19.5, 15.5, 561, 244 + extra, 4); context.strokeStyle = 'rgba(255,250,229,.68)'; context.lineWidth = 2; context.stroke();
        context.save();
        context.beginPath(); context.roundRect(19, 15, 562, 245 + extra, 4); context.clip();
        context.strokeStyle = 'rgba(130,83,39,.10)'; context.lineWidth = 1;
        for (let y = 31; y < 260 + extra; y += 21) { context.beginPath(); context.moveTo(19, y); context.lineTo(581, y); context.stroke(); }
        context.restore();

        roundedBox(context, 30, 27, 132, 22, 6, '#b5d94c', '#518238');
        roundedBox(context, 436, 27, 134, 22, 6, '#b5d94c', '#518238');
        text(context, rateText, 96, 42, `700 12px ${sans}`, '#274f25', 'center');
        text(context, dateText, 503, 42, `700 12px ${sans}`, '#274f25', 'center');

        roundedBox(context, 191, 3, 218, 34, 4, accent, '#73431f');
        context.strokeStyle = 'rgba(255,239,179,.72)'; context.lineWidth = 1; context.strokeRect(194, 6, 212, 28);
        context.fillStyle = '#edcb78'; context.beginPath(); context.arc(198, 9, 2.5, 0, Math.PI * 2); context.fill(); context.beginPath(); context.arc(402, 9, 2.5, 0, Math.PI * 2); context.fill();
        text(context, '剩余价值', 300, 26, `800 17px ${sans}`, '#fff6d7', 'center');

        roundedBox(context, 31, 68, 207, 120, 5, 'rgba(255,248,231,.94)', '#c99444');
        context.beginPath(); context.roundRect(33, 70, 203, 116, 3); context.strokeStyle = '#f6dfac'; context.lineWidth = 2; context.stroke();
        roundedBox(context, 43, 96, 43, 43, 21, '#f4b13a', '#60983e');
        context.beginPath(); context.arc(64.5, 117.5, 17.5, 0, Math.PI * 2); context.strokeStyle = '#ffe37c'; context.lineWidth = 3; context.stroke();
        context.beginPath(); context.ellipse(65, 87, 7, 10, -0.28, 0, Math.PI * 2); context.fillStyle = '#8fca54'; context.fill(); context.strokeStyle = '#4b8a38'; context.lineWidth = 2; context.stroke();
        text(context, '剩余价值', 96, 94, `700 12px ${sans}`, '#876232');
        text(context, `¥${cny.toFixed(2)}`, 96, 126, `800 27px ${sans}`, '#9b5c19');
        text(context, `${currencySymbol(values.currency)}${formatAmount(values.renewalAmount)} × ${result.cyclesLeft.toFixed(2)} 个周期`, 96, 146, `500 12px ${sans}`, '#80633e');
        text(context, `= ${currencySymbol(values.currency)}${formatAmount(result.value)}`, 96, 163, `500 12px ${sans}`, '#80633e');

        roundedBox(context, 250, 68, 319, 64, 4, 'rgba(255,250,229,.80)', '#d6ac67');
        context.strokeStyle = '#e0c48e'; context.lineWidth = 1; context.beginPath(); context.moveTo(409.5, 69); context.lineTo(409.5, 131); context.stroke();
        text(context, '续费金额 / 周期', 262, 91, `400 12px ${sans}`, '#8b6b42');
        text(context, renewal, 262, 117, `700 13px ${sans}`, '#365a31');
        text(context, '到期日期', 422, 91, `400 12px ${sans}`, '#8b6b42');
        text(context, values.expiryDate || '—', 422, 117, `700 13px ${sans}`, '#365a31');
        roundedBox(context, 250, 144, 319, 44, 4, '#fff8e6', '#d5aa62');
        text(context, '剩余天数 / 周期', 262, 160, `400 12px ${sans}`, '#8b6b42');
        text(context, progressText, 262, 178, `700 12px ${sans}`, '#2e6b39');
        for (let index = 0; index < 10; index += 1) {
          const x = 447 + index * 12;
          context.fillStyle = index < filledPixels ? accent : '#f1e6c6';
          context.fillRect(x, 169, 10, 8);
          context.strokeStyle = index < filledPixels ? '#2e7331' : '#b89b67'; context.lineWidth = 1; context.strokeRect(x + .5, 169.5, 9, 7);
        }

        let previewTop = '未填写预出价格';
        let previewBottom = '填写总价或溢价后显示预览';
        let previewColor = '#718096';
        if (Number.isFinite(askingPrice) && askingPrice >= 0) {
          if (cny === 0) { previewTop = `溢价 ¥${askingPrice.toFixed(2)}`; previewBottom = '剩余价值为 0'; previewColor = '#c04444'; }
          else if (askingPrice > cny) { previewTop = `溢价 ¥${(askingPrice - cny).toFixed(2)}`; previewBottom = `总价 ¥${askingPrice.toFixed(2)} − 剩余价值 ¥${cny.toFixed(2)}`; previewColor = '#c04444'; }
          else if (askingPrice === cny) { previewTop = '剩余价值出'; previewBottom = `总价 ¥${askingPrice.toFixed(2)}`; previewColor = '#27834a'; }
          else { previewTop = `${(askingPrice / cny * 10).toFixed(1)} 折`; previewBottom = `总价 ¥${askingPrice.toFixed(2)} ÷ 剩余价值 ¥${cny.toFixed(2)}`; previewColor = '#27834a'; }
        }
        // 价格预览和回本周期共用一套版式：左边图标 + 标签，值往中间靠上，算式贴右。
        const stardewRow = (rowY, label, value, valueColor, detail) => {
          const rowHeight = 43;
          roundedBox(context, 31, rowY, 538, rowHeight, 5, '#f2d681', '#a6702a');
          context.beginPath(); context.roundRect(33, rowY + 2, 534, rowHeight - 4, 3); context.strokeStyle = '#ffe8a8'; context.lineWidth = 2; context.stroke();
          roundedBox(context, 42, rowY + 8, 29, 29, 15, '#f3b632', '#966326');
          text(context, '¥', 56.5, rowY + 30, `800 16px Georgia`, '#8b5520', 'center');
          text(context, label, 82, rowY + 28, `700 12px ${sans}`, '#7c4b20');
          text(context, value, 140, rowY + 28, `800 20px ${sans}`, valueColor);
          if (detail) text(context, detail, 558, rowY + 27, `500 12px ${sans}`, '#89633a', 'right');
        };
        stardewRow(197, '价格预览', previewTop, previewColor, previewBottom);
        if (payback) {
          const rowY = 247;
          roundedBox(context, 31, rowY, 538, 43, 5, '#f2d681', '#a6702a');
          context.beginPath(); context.roundRect(33, rowY + 2, 534, 39, 3); context.strokeStyle = '#ffe8a8'; context.lineWidth = 2; context.stroke();
          drawClockBadge(context, 56.5, rowY + 22, 14.5, { fill: '#f3b632', line: '#966326', hand: '#8b5520' });
          drawPaybackBox(context, payback, {
            x: 31, y: rowY, width: 538, height: 43, baseline: rowY + 28, padding: 12, iconWidth: 39,
            labelFont: `700 12px ${sans}`, resultFont: `800 20px ${sans}`, detailFont: `500 12px ${sans}`,
            labelColor: '#7c4b20', resultColor: '#27834a', detailColor: '#89633a',
          });
        }
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('卡片生成失败')), 'image/png');
      };
      background.onerror = () => reject(new Error('卡片背景加载失败'));
      background.crossOrigin = 'anonymous';
      background.src = VALUE_CARD_BACKGROUNDS[style];
    });
  }

  function createCustomValueCard(values, rate, result, askingPrice, backgroundSource, payback = null) {
    const cardWidth = 600;
    const cardHeight = 275;
    const extra = payback ? 60 : 0;
    const canvas = document.createElement('canvas');
    canvas.width = cardWidth * 2; canvas.height = (cardHeight + extra) * 2;
    const background = new Image();
    const box = (context, x, y, width, height, radius, fill, stroke = '') => {
      context.beginPath(); context.roundRect(x, y, width, height, radius);
      if (fill) { context.fillStyle = fill; context.fill(); }
      if (stroke) { context.strokeStyle = stroke; context.lineWidth = 1; context.stroke(); }
      if (fill) {
        context.save(); context.beginPath(); context.roundRect(x + 1, y + 1, width - 2, height - 2, Math.max(0, radius - 1)); context.clip();
        const highlight = context.createLinearGradient(0, y, 0, y + 12); highlight.addColorStop(0, 'rgba(255,255,255,.24)'); highlight.addColorStop(1, 'rgba(255,255,255,0)');
        context.fillStyle = highlight; context.fillRect(x + 1, y + 1, width - 2, 12); context.restore();
      }
    };
    const text = (context, value, x, y, font, color, align = 'left', shadow = '') => {
      context.save(); context.font = font; context.fillStyle = color; context.textAlign = align;
      if (shadow) { context.shadowColor = shadow; context.shadowBlur = 2; context.shadowOffsetY = 1; }
      context.fillText(value, x, y); context.restore();
    };
    return new Promise((resolve, reject) => {
      background.onload = () => {
        const context = canvas.getContext('2d');
        context.scale(2, 2);
        const sans = '-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
        const cny = result.value * rate.rate;
        const renewal = `${currencySymbol(values.currency)}${formatAmount(values.renewalAmount)} / ${values.renewalCycle || '—'}`;
        const rateText = values.currency === 'CNY' ? '人民币计价' : `$1 = ¥${rate.rate.toFixed(5)}`;
        let preview = '未填写预出价格'; let previewColor = '#ff95ca';
        if (Number.isFinite(askingPrice) && askingPrice >= 0) {
          if (cny === 0) preview = `溢价 ¥${askingPrice.toFixed(2)}`;
          else if (askingPrice > cny) preview = `溢价 ¥${(askingPrice - cny).toFixed(2)}`;
          else if (askingPrice === cny) { preview = '剩余价值出'; previewColor = '#91ffb2'; }
          else { preview = `${(askingPrice / cny * 10).toFixed(1)} 折`; previewColor = '#91ffb2'; }
        }
        const backdrop = document.createElement('canvas'); backdrop.width = cardWidth * 2; backdrop.height = cardHeight * 2;
        const backdropContext = backdrop.getContext('2d');
        backdropContext.scale(2, 2);
        backdropContext.save(); backdropContext.beginPath(); backdropContext.roundRect(0, 0, 600, 275, 24); backdropContext.clip();
        backdropContext.filter = 'brightness(1.04) saturate(1.05)'; backdropContext.drawImage(background, -6, -3, 612, 281); backdropContext.filter = 'none';
        const shade = backdropContext.createLinearGradient(0, 0, 600, 275);
        shade.addColorStop(0, 'rgba(72,192,255,.08)'); shade.addColorStop(.48, 'rgba(255,255,255,.03)'); shade.addColorStop(1, 'rgba(255,182,127,.08)');
        backdropContext.fillStyle = shade; backdropContext.fillRect(0, 0, 600, 275); backdropContext.restore();
        context.save(); context.beginPath(); context.roundRect(0, 0, 600, 275 + extra, 24); context.clip();
        context.drawImage(backdrop, 0, 0, cardWidth, cardHeight);
        context.filter = 'blur(4px) saturate(160%)'; context.drawImage(backdrop, 0, 0, cardWidth, cardHeight + extra); context.filter = 'none';
        context.fillStyle = 'rgba(255,255,255,.10)'; context.fillRect(0, 0, 600, 275 + extra);
        if (payback) { context.fillStyle = 'rgba(8,32,52,.34)'; context.fillRect(0, 275, 600, extra); }
        const top = context.createLinearGradient(0, 0, 600, 0); top.addColorStop(0, '#83e7ff'); top.addColorStop(.48, '#fff19a'); top.addColorStop(1, '#ffb3d5'); context.fillStyle = top; context.fillRect(0, 0, 600, 4);
        context.restore();
        context.beginPath(); context.roundRect(.5, .5, 599, 274 + extra, 24); context.strokeStyle = 'rgba(255,255,255,.56)'; context.stroke();
        text(context, '剩余价值', 24, 32, `800 14px ${sans}`, '#fff', 'left', 'rgba(7,42,67,.58)');
        text(context, `¥${cny.toFixed(2)}`, 24, 65, `800 30px ${sans}`, '#fff36b', 'left', 'rgba(80,50,0,.58)');
        text(context, '价值计算日期', 576, 29, `700 12px ${sans}`, '#fff', 'right', 'rgba(7,42,67,.58)');
        text(context, values.tradeDate || '—', 576, 51, `700 14px ${sans}`, '#7eeaff', 'right', 'rgba(0,67,93,.68)');
        const cards = [
          ['续费金额 / 周期', renewal, '#fff069'],
          ['到期日期', values.expiryDate || '—', '#73eaff'],
          ['剩余天数', `${result.daysLeft} 天`, '#91ffb2'],
        ];
        cards.forEach(([label, value, color], index) => {
          const x = 24 + index * 188;
          box(context, x, 80, 176, 69, 14, 'rgba(255,255,255,.16)', 'rgba(255,255,255,.35)');
          text(context, label, x + 13, 106, `700 12px ${sans}`, '#fff', 'left', 'rgba(7,42,67,.58)');
          text(context, value, x + 13, 130, `700 15px ${sans}`, color, 'left', color === '#fff069' ? 'rgba(80,50,0,.6)' : color === '#73eaff' ? 'rgba(0,67,93,.7)' : 'rgba(0,74,37,.7)');
        });
        box(context, 24, 159, 264, 34, 12, 'rgba(255,255,255,.13)');
        box(context, 300, 159, 276, 34, 12, 'rgba(255,255,255,.13)');
        text(context, '剩余周期', 37, 181, `700 12px ${sans}`, '#fff', 'left', 'rgba(7,42,67,.58)'); text(context, cyclesLeftText(result), 275, 181, `700 15px ${sans}`, '#fff069', 'right', 'rgba(80,50,0,.6)');
        text(context, '今日汇率', 313, 181, `700 12px ${sans}`, '#fff', 'left', 'rgba(7,42,67,.58)'); text(context, rateText, 563, 181, `700 15px ${sans}`, '#91ffb2', 'right', 'rgba(0,74,37,.7)');
        // 和上面「剩余周期 / 今日汇率」同款半透明卡片：左图标 + 标签，值靠中，公式贴右。
        const customRow = (rowY, label, value, valueColor, detail, iconDraw) => {
          box(context, 24, rowY, 552, 42, 12, 'rgba(255,255,255,.13)');
          if (iconDraw) iconDraw(context, 45, rowY + 21);
          text(context, label, 68, rowY + 26, `700 12px ${sans}`, '#fff', 'left', 'rgba(7,42,67,.58)');
          text(context, value, 132, rowY + 27, `800 19px ${sans}`, valueColor, 'left', valueColor === '#91ffb2' ? 'rgba(0,74,37,.7)' : 'rgba(105,0,55,.68)');
          if (detail) text(context, detail, 563, rowY + 26, `500 12px ${sans}`, '#bfe9ff', 'right', 'rgba(0,67,93,.68)');
        };
        customRow(219, '价格预览', preview, previewColor, '', null);
        if (payback) {
          customRow(269, '回本周期', payback.result, '#91ffb2', payback.detail, (target, cx, cy) => {
            target.save(); target.beginPath(); target.arc(cx, cy, 12, 0, Math.PI * 2); target.fillStyle = 'rgba(255,255,255,.22)'; target.fill();
            target.strokeStyle = '#fff'; target.lineWidth = 1.4; target.stroke();
            target.beginPath(); target.moveTo(cx, cy - 5.5); target.lineTo(cx, cy); target.lineTo(cx + 5, cy + 3);
            target.strokeStyle = '#fff'; target.lineWidth = 1.6; target.lineCap = 'round'; target.stroke(); target.lineCap = 'butt'; target.restore();
          });
        }
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('卡片生成失败')), 'image/png');
      };
      background.onerror = () => reject(new Error('自定义背景加载失败'));
      background.src = backgroundSource;
    });
  }

  function createTankValueCard(values, rate, result, askingPrice, payback = null) {
    const cardWidth = 600;
    const cardHeight = 275;
    const extra = payback ? 54 : 0;
    const canvas = document.createElement('canvas');
    canvas.width = cardWidth * 2; canvas.height = (cardHeight + extra) * 2;
    const background = new Image();
    const text = (context, value, x, y, font, color, align = 'left') => {
      context.font = font;
      context.fillStyle = color;
      context.textAlign = align;
      context.fillText(value, x, y);
    };
    return new Promise((resolve, reject) => {
      background.onload = () => {
        const context = canvas.getContext('2d');
        context.scale(2, 2);
        const font = '"Courier New",monospace';
        const cny = result.value * rate.rate;
        const renewal = `${currencySymbol(values.currency)}${formatAmount(values.renewalAmount)} / ${values.renewalCycle || '—'}`;
        const currency = currencyCode(values.currency) || values.currency || '—';
        const rateText = values.currency === 'CNY' ? '人民币计价' : `${currencySymbol(values.currency)}1 = ¥${rate.rate.toFixed(5)}`;
        const rows = [
          ['续费金额 / 周期', renewal, '#d7bb82'],
          ['到期日期', values.expiryDate || '—', '#d7bb82'],
          ['剩余天数', `${result.daysLeft} 天`, '#f4f0df'],
          ['剩余周期', cyclesLeftText(result), '#f4f0df'],
          ['今日汇率', rateText, '#6ac66f'],
        ];
        let previewTop = '未填写预出价格';
        let previewColor = '#d7bb82';
        if (Number.isFinite(askingPrice) && askingPrice >= 0) {
          if (cny === 0) { previewTop = `溢价 ¥${askingPrice.toFixed(2)}`; previewColor = '#dc6560'; }
          else if (askingPrice > cny) { previewTop = `溢价 ¥${(askingPrice - cny).toFixed(2)}`; previewColor = '#dc6560'; }
          else if (askingPrice === cny) { previewTop = '剩余价值出'; previewColor = '#6ac66f'; }
          else { previewTop = `${(askingPrice / cny * 10).toFixed(1)} 折`; previewColor = '#6ac66f'; }
        }

        context.drawImage(background, 0, 0, cardWidth, cardHeight + extra);
        context.strokeStyle = '#b8b9b4'; context.lineWidth = 3; context.strokeRect(10.5, 10.5, 579, 254 + extra);
        context.strokeStyle = '#30312e'; context.lineWidth = 1; context.strokeRect(14.5, 14.5, 571, 246 + extra);
        context.beginPath(); context.moveTo(137.5, 10); context.lineTo(137.5, 265); context.moveTo(462.5, 10); context.lineTo(462.5, 265); context.strokeStyle = '#f4f0df'; context.lineWidth = 2; context.stroke();
        text(context, '剩余价值', 148, 31, `900 15px ${font}`, '#b94b4a');
        text(context, `¥${cny.toFixed(2)}`, 452, 31, `900 16px ${font}`, '#d7bb82', 'right');
        text(context, '结算日期', 285, 54, `900 14px ${font}`, '#f4f0df', 'right');
        text(context, values.tradeDate || '—', 312, 54, `900 14px ${font}`, '#d7bb82');

        rows.forEach(([label, value, color], index) => {
          const y = 87 + index * 31;
          text(context, label, 254, y, `900 14px ${font}`, '#f4f0df', 'right');
          text(context, value, 312, y, `900 14px ${font}`, color);
          if (index < rows.length - 1) {
            context.beginPath(); context.setLineDash([2, 2]); context.moveTo(148, y + 9.5); context.lineTo(452, y + 9.5); context.strokeStyle = '#555'; context.lineWidth = 1; context.stroke(); context.setLineDash([]);
          }
        });

        // 价格预览和回本周期共用一套版式：方框 + 左侧圆标（¥ / 钟表）+ 标签，值靠中，公式贴右。
        const tankRow = (rowY, label, value, valueColor, detail) => {
          const rowHeight = 30;
          context.fillStyle = 'rgba(0,0,0,.9)'; context.fillRect(145, rowY - 2, 310, rowHeight + 4);
          context.strokeStyle = '#f4f0df'; context.lineWidth = 1; context.strokeRect(147.5, rowY + .5, 305, rowHeight - 1);
          context.strokeStyle = '#555'; context.lineWidth = 1; context.strokeRect(150.5, rowY + 3.5, 299, rowHeight - 7);
          const cx = 165; const cy = rowY + rowHeight / 2;
          context.beginPath(); context.arc(cx, cy, 9, 0, Math.PI * 2); context.strokeStyle = '#f4f0df'; context.lineWidth = 1; context.stroke();
          if (label === '价格预览') text(context, '¥', cx, cy + 4, `900 11px ${font}`, '#d7bb82', 'center');
          else {
            context.beginPath(); context.moveTo(cx, cy - 4); context.lineTo(cx, cy); context.lineTo(cx + 3.6, cy + 2.2);
            context.strokeStyle = '#6ac66f'; context.lineWidth = 1.4; context.lineCap = 'round'; context.stroke(); context.lineCap = 'butt';
          }
          context.font = `900 11px ${font}`;
          text(context, label, 178, rowY + 20, `900 11px ${font}`, '#f4f0df');
          const valueX = 178 + context.measureText(label).width + 9;
          text(context, value, valueX, rowY + 20, `900 12px ${font}`, valueColor);
          if (detail) {
            // 公式贴右；等宽字体在真实环境里偏宽，按剩余空间逐级缩到放得下为止。
            context.font = `900 12px ${font}`;
            const valueEnd = valueX + context.measureText(value).width;
            for (const size of [9, 8, 7]) {
              context.font = `700 ${size}px ${font}`;
              const width = context.measureText(detail).width;
              if (valueEnd + 10 + width <= 446) { text(context, detail, 446, rowY + 19, `700 ${size}px ${font}`, '#d7bb82', 'right'); break; }
            }
          }
        };
        tankRow(236, '价格预览', previewTop, previewColor, '');
        if (payback) tankRow(272, '回本周期', payback.result, '#6ac66f', payback.detail);
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('卡片生成失败')), 'image/png');
      };
      background.onerror = () => reject(new Error('卡片背景加载失败'));
      background.crossOrigin = 'anonymous';
      background.src = VALUE_CARD_BACKGROUNDS.tank;
    });
  }

  function createValueCard(values, app, rate = activeRate(app), payback = null) {
    const result = calculation(values);
    if (!result || !rate) throw new Error('请先填写有效的续费信息并等待汇率加载完成');
    const askingPrice = effectiveAskingPrice(values, rate);
    const settings = personalSettings();
    const style = settings.valueCardStyle;
    if (style === 'custom') {
      if (!settings.customValueCardBackground) throw new Error('请先在个性化配置上传自定义背景');
      return createCustomValueCard(values, rate, result, askingPrice, settings.customValueCardBackground, payback);
    }
    if (style === 'tank') return createTankValueCard(values, rate, result, askingPrice, payback);
    if (style !== 'default') return createStardewValueCard(values, rate, result, askingPrice, style, payback);
    const cny = result.value * rate.rate;
    const canvas = document.createElement('canvas');
    const cardWidth = 1200;
    const cardHeight = 550;
    // 默认样式本来就有富余高度，回本周期直接画在底部留白里，不用加高。
    canvas.width = cardWidth; canvas.height = cardHeight;
    const context = canvas.getContext('2d');
    const roundedBox = (x, y, width, height, radius, fill, stroke = '') => {
      context.beginPath();
      context.roundRect(x, y, width, height, radius);
      if (fill) { context.fillStyle = fill; context.fill(); }
      if (stroke) { context.strokeStyle = stroke; context.lineWidth = 2; context.stroke(); }
    };
    const sans = '-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
    const date = values.tradeDate || '—';
    context.beginPath();
    context.roundRect(2, 2, cardWidth - 4, cardHeight - 4, 28);
    context.fillStyle = '#f8fafc'; context.fill();
    context.strokeStyle = '#dbe4ef'; context.lineWidth = 3; context.stroke();
    roundedBox(2, 2, cardWidth - 4, 108, 26, '#27334a');
    context.fillStyle = '#fff'; context.font = `700 34px ${sans}`;
    context.fillText('剩余价值', 42, 55);
    context.fillStyle = '#bdc9da'; context.font = `400 21px ${sans}`;
    context.fillText('按续费金额、周期与计算日期估算', 42, 88);
    context.textAlign = 'right'; context.fillStyle = '#fff3d8'; context.font = `600 24px ${sans}`;
    context.fillText(`剩余 ${result.daysLeft} 天`, 1158, 55);
    context.fillStyle = '#bdc9da'; context.font = `400 20px ${sans}`;
    context.fillText(cyclesLeftText(result), 1158, 87); context.textAlign = 'left';

    const info = [
      ['续费金额 / 周期', `${currencySymbol(values.currency)}${formatAmount(values.renewalAmount)} / ${values.renewalCycle || '—'}`],
      ['到期日期', values.expiryDate || '—'],
      ['价值计算日期', date],
    ];
    const infoWidth = 368;
    info.forEach(([label, value], index) => {
      const x = 32 + index * (infoWidth + 16);
      roundedBox(x, 138, infoWidth, 98, 16, '#fff', '#dfe7f0');
      context.fillStyle = '#718096'; context.font = `500 19px ${sans}`;
      context.fillText(label, x + 20, 172);
      context.fillStyle = '#27334a'; context.font = `650 26px ${sans}`;
      context.fillText(value, x + 20, 210);
    });

    roundedBox(32, 264, 544, 238, 20, '#fff8e9', '#efd39a');
    context.fillStyle = '#8b641e'; context.font = `600 22px ${sans}`;
    context.fillText('剩余价值', 60, 305);
    context.fillStyle = '#d9961c'; context.font = `750 76px ${sans}`;
    context.fillText(`¥${cny.toFixed(2)}`, 60, 391);
    context.fillStyle = '#718096'; context.font = `500 18px ${sans}`;
    context.fillText(`${currencySymbol(values.currency)}${formatAmount(values.renewalAmount)} × ${result.cyclesLeft.toFixed(2)} 个周期 = ${currencySymbol(values.currency)}${result.value.toFixed(2)}`, 60, 438);
    context.fillStyle = '#95a3b8'; context.font = `400 18px ${sans}`;
    context.fillText(`汇率：1 ${currencyCode(values.currency) || values.currency || '—'} = ${rate.rate.toFixed(4)} CNY`, 60, 476);

    let previewTop = '未填写预出价格';
    let previewBottom = '填写总价或溢价后显示预览';
    let previewColor = '#718096';
    if (Number.isFinite(askingPrice) && askingPrice >= 0) {
      if (cny === 0) { previewTop = `溢价 ¥${askingPrice.toFixed(2)}`; previewBottom = '剩余价值为 0'; previewColor = '#c04444'; }
      else if (askingPrice > cny) { previewTop = `溢价 ¥${(askingPrice - cny).toFixed(2)}`; previewBottom = `总价 ¥${askingPrice.toFixed(2)} − 剩余价值 ¥${cny.toFixed(2)}`; previewColor = '#c04444'; }
      else if (askingPrice === cny) { previewTop = '剩余价值出'; previewBottom = `总价 ¥${askingPrice.toFixed(2)}`; previewColor = '#27834a'; }
      else { previewTop = `${(askingPrice / cny * 10).toFixed(1)} 折`; previewBottom = `总价 ¥${askingPrice.toFixed(2)} ÷ 剩余价值 ¥${cny.toFixed(2)}`; previewColor = '#27834a'; }
    }
    roundedBox(592, 264, 576, 238, 20, '#fff', '#dfe7f0');
    // 图标 + 标签在上、值居中略偏上，公式统一贴右边，和回本周期那条对齐。
    roundedBox(620, 292, 44, 44, 22, '#fff3d8', '#efd39a');
    context.fillStyle = '#d9961c'; context.font = `750 26px Georgia`; context.textAlign = 'center';
    context.fillText('¥', 642, 323); context.textAlign = 'left';
    context.fillStyle = '#52627c'; context.font = `600 22px ${sans}`;
    context.fillText('价格预览', 680, 322);
    context.fillStyle = previewColor; context.font = `750 60px ${sans}`;
    context.fillText(previewTop, 620, 400);
    context.textAlign = 'right';
    context.fillStyle = '#718096'; context.font = `500 20px ${sans}`;
    context.fillText(previewBottom, 1140, 400);
    context.textAlign = 'left';
    context.fillStyle = '#95a3b8'; context.font = `400 18px ${sans}`;
    context.fillText('价格以人民币计算', 620, 462);
    if (payback) {
      // 和上面两个框一样是白底描边的框，左侧钟表圆标，结果用绿色，公式接到右边。
      drawPaybackBox(context, payback, {
        x: 32, y: 508, width: 1136, height: 38, baseline: 534, padding: 24, iconWidth: 39,
        box: (target, boxX, boxY, boxWidth, boxHeight) => roundedBox(target, boxX, boxY, boxWidth, boxHeight, 16, '#fff', '#dfe7f0'),
        icon: (target, cx, cy) => drawClockBadge(target, cx, cy, 15, { fill: '#fff3d8', line: '#efd39a', hand: '#d9961c' }),
        labelFont: `600 20px ${sans}`, resultFont: `750 24px ${sans}`, detailFont: `400 18px ${sans}`,
        labelColor: '#718096', resultColor: '#27834a', detailColor: '#95a3b8',
      });
    }
    return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('卡片生成失败')), 'image/png'));
  }

  // stage 区分「取 API Key」和「上传图片」两步，报错文案和 401 后的处理才不会混在一起。
  function nodeImageRequest(options, stage = 'upload') {
    if (typeof GM_xmlhttpRequest !== 'function') throw new Error('请在 Tampermonkey 中运行脚本以上传图片');
    const label = stage === 'key' ? '获取 NodeImage API Key 失败' : '上传失败';
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        ...options,
        withCredentials: true,
        responseType: 'json',
        onload: (response) => response.status === 200 ? resolve(response.response) : reject(Object.assign(new Error(`${label}（HTTP ${response.status}）`), { status: response.status, stage })),
        onerror: () => reject(Object.assign(new Error(stage === 'key' ? '获取 NodeImage API Key 网络错误' : '图片上传网络错误'), { stage })),
      });
    });
  }

  async function getNodeImageApiKey(force = false) {
    const cached = !force && typeof GM_getValue === 'function' ? GM_getValue(NODEIMAGE_KEY, '') : '';
    if (cached) return cached;
    let response;
    try {
      response = await nodeImageRequest({ method: 'GET', url: 'https://api.nodeimage.com/api/user/api-key', headers: { Accept: 'application/json' } }, 'key');
    } catch (error) {
      if (error.status === 401 || error.status === 403) throw new Error('未获取到 NodeImage API Key，请在本浏览器重新登录 nodeimage.com 后重试');
      throw error;
    }
    if (!response?.api_key) throw new Error('未获取到 NodeImage API Key，请在本浏览器重新登录 nodeimage.com 后重试');
    GM_setValue(NODEIMAGE_KEY, response.api_key);
    return response.api_key;
  }

  async function uploadValueCard(values, app, rate, payback = null) {
    const blob = await createValueCard(values, app, rate, payback);
    const upload = async (forceKey = false) => {
      const data = new FormData();
      data.append('image', new File([blob], 'nodeseek-value-card.png', { type: 'image/png' }));
      const apiKey = await getNodeImageApiKey(forceKey);
      return nodeImageRequest({ method: 'POST', url: 'https://api.nodeimage.com/api/upload', headers: { Accept: 'application/json', 'X-API-Key': apiKey }, data });
    };
    let response;
    try {
      response = await upload();
    } catch (error) {
      // 只有上传这一步 401 才可能是缓存的 Key 失效；取 Key 失败已提示重新登录，清 Key 再重试没有意义。
      if (error.stage !== 'upload' || error.status !== 401) throw error;
      typeof GM_setValue === 'function' && GM_setValue(NODEIMAGE_KEY, '');
      response = await upload(true);
    }
    if (!response?.success || !response?.links?.markdown) {
      if (String(response?.error || '').toLowerCase().match(/unauthorized|invalid api key|未授权|无效/)) typeof GM_setValue === 'function' && GM_setValue(NODEIMAGE_KEY, '');
      throw new Error(response?.error || 'NodeImage 未返回图片链接');
    }
    return response.links.markdown;
  }

  // 预出价格相对剩余价值的结论：溢价多少、打几折、还是正好按剩余价值出。
  // 出鸡模板的标题段和回帖/私信计算器的回填共用一个口径，避免两边说法不一致。
  function priceVerdict(askingPrice, premium, remainingCny) {
    if (Number.isFinite(premium)) return `溢价 ¥${premium.toFixed(2)}`;
    if (!Number.isFinite(remainingCny) || remainingCny === 0) return `溢价 ¥${askingPrice.toFixed(2)}`;
    if (askingPrice > remainingCny) return `溢价 ¥${(askingPrice - remainingCny).toFixed(2)}`;
    if (askingPrice < remainingCny) return `剩余价值 ${(askingPrice / remainingCny * 10).toFixed(1)} 折`;
    return '剩余价值出';
  }

  function titlePricePreview(values, rate) {
    const askingPrice = effectiveAskingPrice(values, rate);
    if (!Number.isFinite(askingPrice) || askingPrice < 0) return '';
    const result = calculation(values);
    const remainingCny = result && rate ? result.value * rate.rate : null;
    const premium = parsePrice(values.askingPremium);
    const verdict = priceVerdict(askingPrice, premium, remainingCny);
    if (verdict === '剩余价值出') return `剩余价值 ¥${askingPrice} 出`;
    if (Number.isFinite(premium) && (!Number.isFinite(remainingCny) || remainingCny === 0)) return verdict;
    return `总价 ${formatPrice(askingPrice, '¥')} · ${verdict}`;
  }

  function suggestedTitle(values, rate) {
    const titleValues = titleFieldValues(values, rate);
    const parts = personalSettings().titleFields.map((field) => titleValues[field]).filter(Boolean);
    return parts.length ? `【出】${parts.join(' · ')}` : '';
  }

  function titleFieldValues(values, rate) {
    return {
      ...Object.fromEntries(TITLE_FIELD_OPTIONS.map(([name]) => [name, String(values[name] || '').trim()])),
      askingPrice: titlePricePreview(values, rate),
      transferTags: (values.transferTags || []).join(' / '),
    };
  }

  function multiMachineTitle(machines, app) {
    const entries = machines.map((machine) => {
      const price = effectiveAskingPrice(machine, rateForValues(app, machine));
      const parts = titleFieldValues(machine, rateForValues(app, machine));
      if (!Number.isFinite(price)) parts.askingPrice = '';
      return personalSettings().titleFields.map((field) => parts[field]).filter(Boolean).join(' ');
    }).filter(Boolean);
    return entries.length ? `【出】${entries.join(' · ')}` : '';
  }

  function tableRenewalInfo(values) {
    const fields = personalSettings().renewalFields;
    return [
      fields.includes('renewal') && [values.renewalAmount ? `${currencySymbol(values.currency)}${formatAmount(values.renewalAmount)}` : '', values.renewalCycle].filter(Boolean).join('/'),
      fields.includes('tradeDate') && values.tradeDate ? `交易 ${values.tradeDate}` : '',
    ].filter(Boolean).join(' · ');
  }

  function tableValueAndExpiry(values, rate) {
    const fields = personalSettings().renewalFields;
    const result = calculation(values);
    return [
      fields.includes('remainingValue') && result && rate ? `¥${(result.value * rate.rate).toFixed(2)}` : '',
      fields.includes('expiryDate') && values.expiryDate ? values.expiryDate : '',
    ].filter(Boolean).join('/') || '—';
  }

  function refreshTitle(app) {
    const title = app.querySelector('[name="postTitle"]');
    if (!title || !app._nsitMachines) return;
    saveActiveMachine(app);
    const machines = app._nsitMachines.filter(machineReady);
    const suggestion = machines.length > 1
      ? multiMachineTitle(machines, app)
      : suggestedTitle(formValues(app), activeRate(app));
    if (suggestion) title.value = suggestion;
  }

  function buyFormValues(app) {
    const values = Object.fromEntries(new FormData(app.querySelector('#nsit-buy-form')).entries());
    values.buyTags = Array.from(app.querySelectorAll('[name="buyTags"]:checked'), (input) => input.value);
    return values;
  }

  function buyPersonalSettings() {
    const defaults = { presetTags: [], customTags: [], titleFields: DEFAULT_BUY_TITLE_FIELDS, postRemarks: '' };
    try {
      const saved = JSON.parse(localStorage.getItem(BUY_PERSONALIZATION_KEY) || '{}');
      return {
        presetTags: Array.isArray(saved.presetTags) ? saved.presetTags.filter((tag) => BUY_PRESET_TAGS.includes(tag)) : defaults.presetTags,
        customTags: Array.isArray(saved.customTags) ? saved.customTags.filter(Boolean) : defaults.customTags,
        titleFields: Array.isArray(saved.titleFields) ? saved.titleFields.filter((field) => BUY_TITLE_FIELD_OPTIONS.some(([value]) => value === field)) : defaults.titleFields,
        postRemarks: String(saved.postRemarks || '').trim(),
      };
    } catch (_) { return defaults; }
  }

  function renderBuyPersonalization(app) {
    const container = app.querySelector('[data-nsit-buy-personal-tags]');
    if (!container) return;
    const settings = buyPersonalSettings();
    const selected = new Set(Array.from(app.querySelectorAll('[name="buyTags"]:checked'), (input) => input.value));
    const baseTags = new Set(BUY_PRESET_TAGS);
    container.innerHTML = settings.customTags.filter((tag) => !baseTags.has(tag)).map((tag) => `<label class="nsit-tag nsit-tag--extras"><input type="checkbox" name="buyTags" value="${escapeHtml(tag)}"${selected.has(tag) ? ' checked' : ''}><span>${escapeHtml(tag)}</span></label>`).join('');
  }

  function applyBuyPersonalSettings(app) {
    const postRemarks = app.querySelector('[name="buyPostRemarks"]');
    const settings = buyPersonalSettings();
    if (postRemarks && settings.postRemarks && !postRemarks.value.trim()) postRemarks.value = settings.postRemarks;
  }

  function buyPersonalizationDialogMarkup() {
    const settings = buyPersonalSettings();
    const tag = (value) => `<label class="nsit-tag nsit-tag--${BUY_TAG_GROUPS[value]}"><input type="checkbox" name="buyPresetTags" value="${escapeHtml(value)}" data-buy-preset-tag-group="${BUY_TAG_GROUPS[value]}"${settings.presetTags.includes(value) ? ' checked' : ''}><span>${escapeHtml(value)}</span></label>`;
    const customTag = (value) => `<span class="nsit-custom-tag" data-nsit-buy-custom-tag="${escapeHtml(value)}">${escapeHtml(value)}<button type="button" data-action="remove-buy-custom-tag" aria-label="删除 ${escapeHtml(value)}">×</button></span>`;
    const titleItem = (value) => `<li data-nsit-buy-title-field="${value}"><span>${escapeHtml(BUY_TITLE_FIELD_OPTIONS.find(([key]) => key === value)?.[1] || value)}</span><button type="button" data-action="add-buy-title-field" aria-label="加入">＋</button><button type="button" data-action="remove-buy-title-field" aria-label="移除">−</button><button type="button" data-action="move-buy-title-field" data-direction="up" aria-label="上移">↑</button><button type="button" data-action="move-buy-title-field" data-direction="down" aria-label="下移">↓</button></li>`;
    const available = BUY_TITLE_FIELD_OPTIONS.map(([value]) => value).filter((value) => !settings.titleFields.includes(value));
    const preview = settings.titleFields.map((value) => BUY_TITLE_FIELD_OPTIONS.find(([key]) => key === value)?.[1]).filter(Boolean).join(' · ') || '未选择字段';
    return `<form class="nsit-personalization-form" data-nsit-buy-personalization-form><div class="nsit-personalization-content"><section><div class="nsit-setting-label"><h4>标签设置</h4><p>预置标签可设为新收鸡帖默认勾选；自定义标签会追加到收鸡表单。</p></div><div class="nsit-tag-list nsit-personalization-tags">${BUY_PRESET_TAGS.map(tag).join('')}<span class="nsit-custom-tag-list" data-nsit-buy-custom-tag-list>${settings.customTags.map(customTag).join('')}</span><span class="nsit-custom-tag-entry"><input data-nsit-buy-custom-tag-input placeholder="自定义标签"><button type="button" data-action="add-buy-custom-tag">添加</button></span></div></section><section><div class="nsit-setting-label"><h4>标题字段和顺序</h4><p>左侧所有字段，右侧为已选字段；用按钮移动和排序。</p></div><div class="nsit-title-preview" data-nsit-buy-title-preview>标题预览：${escapeHtml(preview)}</div><div class="nsit-transfer-box"><ol class="nsit-title-field-order" data-nsit-buy-title-field-available>${available.map(titleItem).join('')}</ol><ol class="nsit-title-field-order" data-nsit-buy-title-field-order>${settings.titleFields.map(titleItem).join('')}</ol></div></section><section><div class="nsit-setting-label"><h4>常用备注</h4><p>打开收鸡表单时自动填入，已有备注不覆盖。</p></div><textarea name="buyPostRemarks" rows="4" placeholder="输入自己常用的收鸡备注">${escapeHtml(settings.postRemarks)}</textarea></section></div><footer><button type="button" data-action="close-buy-personalization">取消</button><button type="submit" class="nsit-primary">保存配置</button></footer></form>`;
  }

  function openBuyPersonalization(app) {
    app.querySelector('[data-nsit-buy-personalization-body]').innerHTML = buyPersonalizationDialogMarkup();
    app.classList.add('nsit-buy-personalization-open');
  }

  function closeBuyPersonalization(app) { app.classList.remove('nsit-buy-personalization-open'); }

  function refreshBuyTitlePreview(app) {
    const preview = app.querySelector('[data-nsit-buy-title-preview]');
    if (preview) preview.textContent = `标题预览：${Array.from(app.querySelectorAll('[data-nsit-buy-title-field-order] [data-nsit-buy-title-field]'), (item) => item.querySelector('span')?.textContent).filter(Boolean).join(' · ') || '未选择字段'}`;
  }

  function saveBuyPersonalizationForm(app) {
    const form = app.querySelector('[data-nsit-buy-personalization-form]');
    if (!form) return;
    const presetTags = Array.from(form.querySelectorAll('[name="buyPresetTags"]:checked'), (input) => input.value);
    localStorage.setItem(BUY_PERSONALIZATION_KEY, JSON.stringify({
      presetTags,
      customTags: Array.from(form.querySelectorAll('[data-nsit-buy-custom-tag]'), (item) => item.dataset.nsitBuyCustomTag),
      titleFields: Array.from(form.querySelectorAll('[data-nsit-buy-title-field-order] [data-nsit-buy-title-field]'), (item) => item.dataset.nsitBuyTitleField),
      postRemarks: form.elements.buyPostRemarks.value.trim(),
    }));
    renderBuyPersonalization(app);
    refreshBuyTitle(app); saveBuyDraft(app); closeBuyPersonalization(app);
    app.querySelector('[data-nsit-buy-status]').textContent = '个性化配置已保存到本地。';
  }

  function buyPriceText(values, compact = false) {
    const amount = () => {
      const value = String(values[`buyPriceValue-${values.buyPriceMode}`] || '').trim();
      return value ? Number(value) : NaN;
    };
    const displayAmount = () => compact ? String(amount()) : amount().toFixed(2);
    if (values.buyPriceMode === 'remainingValue') return '剩余价值收';
    if (values.buyPriceMode === 'premium' && Number.isFinite(amount()) && amount() > .01) return `剩余价值 + ¥${displayAmount()} 收`;
    if (values.buyPriceMode === 'discount' && Number.isFinite(amount()) && amount() >= .1 && amount() <= 9.9) return `剩余价值 ${String(amount())} 折收`;
    if (values.buyPriceMode === 'remainingValueMinus' && Number.isFinite(amount()) && amount() > .01) return `剩余价值 − ¥${displayAmount()} 收`;
    if (values.buyPriceMode === 'total' && Number.isFinite(amount()) && amount() > .01) return `总价 ¥${displayAmount()} 收`;
    if (values.buyPriceMode === 'offer') return '带价聊';
    return '';
  }

  function suggestedBuyTitle(values) {
    const renewal = [values.buyRenewalAmount ? `${currencySymbol(values.buyRenewalCurrency)}${values.buyRenewalAmount}` : '', values.buyRenewalCycle].filter(Boolean).join(' / ');
    const fields = { price: buyPriceText(values, true), vendor: values.buyVendor, model: values.buyModel, cpu: values.buyCpu, memory: values.buyMemory, disk: values.buyDisk, bandwidth: values.buyBandwidth, traffic: values.buyTraffic, renewal, tags: values.buyTags?.join('、') };
    const parts = buyPersonalSettings().titleFields.map((field) => String(fields[field] || '').trim()).filter(Boolean);
    return parts.length ? `【收】${parts.join(' · ')}` : '';
  }

  function refreshBuyTitle(app) {
    const title = app.querySelector('[name="buyPostTitle"]');
    if (title) title.value = suggestedBuyTitle(buyFormValues(app));
  }

  function syncBuyPriceInputs(app) {
    const mode = app.querySelector('[name="buyPriceMode"]:checked')?.value;
    BUY_PRICE_MODES.forEach(([value]) => {
      const input = app.querySelector(`[name="buyPriceValue-${value}"]`);
      if (input) input.disabled = value !== mode;
    });
  }

  function focusBuyPriceValue(app, mode) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const input = app.querySelector(`[name="buyPriceValue-${mode}"]`);
      if (input && !input.disabled) input.focus();
    }));
  }

  function normalizeBuyPriceInput(input) {
    const raw = String(input.value || '').replace(/[^\d.]/g, '');
    const [whole = '', ...fractionParts] = raw.split('.');
    const fraction = fractionParts.join('').slice(0, 2);
    const normalizedWhole = whole.replace(/^0+(?=\d)/, '') || (raw ? '0' : '');
    let value = fractionParts.length ? `${normalizedWhole}.${fraction}` : normalizedWhole;
    if (input.name === 'buyPriceValue-discount') {
      const amount = Number(value);
      if (Number.isFinite(amount) && amount > 9.9) value = '9.9';
    }
    input.value = value;
  }

  function renderBuyMachineCatalogResults(app, records) {
    const container = app.querySelector('[data-nsit-buy-catalog-results]');
    if (!container) return;
    if (!records.length) {
      container.innerHTML = '<p class="nsit-catalog-empty">没有找到匹配的机器配置。</p>';
      return;
    }
    container.innerHTML = records.map((record, index) => `<button type="button" class="nsit-buy-catalog-result" data-nsit-buy-catalog-result="${index}"><strong>${escapeHtml(record.vendor)} · ${escapeHtml(record.model)}</strong><span>${escapeHtml(record.cpu)} · ${escapeHtml(record.memory)} · ${escapeHtml(record.disk)}</span><small>${escapeHtml(record.bandwidth)} · ${escapeHtml(record.traffic)}</small></button>`).join('');
    app._nsitBuyCatalogResults = records;
  }

  async function loadBuyMachineCatalog(app) {
    const input = app.querySelector('[data-nsit-buy-catalog-search]');
    const container = app.querySelector('[data-nsit-buy-catalog-results]');
    if (!input || !container) return;
    const query = input.value.trim();
    app._nsitBuyCatalogSearchAbort?.abort();
    app._nsitBuyCatalogSearchSignature = query;
    if (!MACHINE_CATALOG_API_URL) {
      container.innerHTML = '<p class="nsit-catalog-empty">共享配置服务尚未配置。</p>';
      return;
    }
    if (query && keywordLength(query) < 2) {
      container.innerHTML = '<p class="nsit-catalog-empty">至少输入 2 个字符开始搜索。</p>';
      return;
    }
    container.innerHTML = '<p class="nsit-catalog-empty">正在加载机器配置…</p>';
    try {
      const controller = new AbortController();
      app._nsitBuyCatalogSearchAbort = controller;
      const response = await fetch(catalogApiUrl('v1/public/machine-configs', { q: query, limit: 30 }), { signal: controller.signal });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || `查询失败（HTTP ${response.status}）`);
      if (app._nsitBuyCatalogSearchSignature !== query) return;
      renderBuyMachineCatalogResults(app, data.records || []);
    } catch (error) {
      if (error?.name === 'AbortError' || app._nsitBuyCatalogSearchSignature !== query) return;
      container.innerHTML = `<p class="nsit-catalog-empty">${escapeHtml(error.message || '查询失败，请稍后重试。')}</p>`;
    }
  }

  function scheduleBuyMachineCatalogSearch(app, immediate = false) {
    clearTimeout(app._nsitBuyCatalogSearchTimer);
    if (immediate) { loadBuyMachineCatalog(app); return; }
    app._nsitBuyCatalogSearchTimer = setTimeout(() => loadBuyMachineCatalog(app), 220);
  }

  function applyBuyMachineCatalogRecord(app, record) {
    const setValue = (name, value) => {
      const control = app.querySelector(`[name="${name}"]`);
      if (control) control.value = value;
    };
    setValue('buyVendor', record.vendor || '');
    setValue('buyModel', record.model || '');
    setValue('buyCpu', record.cpu || '');
    setValue('buyMemory', record.memory || '');
    setValue('buyDisk', record.disk || '');
    setValue('buyBandwidth', record.bandwidth || '');
    setValue('buyTraffic', record.traffic || '');
    setValue('buyRenewalCycle', record.renewalCycle || '');
    setValue('buyRenewalAmount', record.renewalAmount || '');
    setValue('buyRenewalCurrency', record.currency || 'USD 美元');
    refreshBuyTitle(app); saveBuyDraft(app);
    app.querySelector(`[name="buyPriceValue-${app.querySelector('[name="buyPriceMode"]:checked')?.value}"]`)?.focus();
  }

  function closeBuyModelSuggestions(app) {
    app.querySelector('.nsit-buy-model-suggest')?.classList.remove('is-open');
  }

  function searchBuyModelSuggestions(app) {
    const vendor = String(app.querySelector('[name="buyVendor"]')?.value || '').trim();
    const model = String(app.querySelector('[name="buyModel"]')?.value || '').trim();
    const vendorQuery = keywordLength(vendor) >= 2 ? vendor : '';
    const signature = `${vendorQuery}\u0000${model}`;
    clearTimeout(app._nsitBuyModelSearchTimer);
    app._nsitBuyModelSearchAbort?.abort();
    app._nsitBuyModelSearchSignature = signature;
    if (!MACHINE_CATALOG_API_URL || keywordLength(model) < 2) { closeBuyModelSuggestions(app); return; }
    app._nsitBuyModelSearchTimer = setTimeout(async () => {
      try {
        const controller = new AbortController();
        app._nsitBuyModelSearchAbort = controller;
        const response = await fetch(catalogApiUrl('v1/machine-configs/search', { vendor: vendorQuery, model }), { signal: controller.signal });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error || `查询失败（HTTP ${response.status}）`);
        if (app._nsitBuyModelSearchSignature !== signature) return;
        const records = data.records || [];
        const menu = app.querySelector('[data-nsit-buy-model-suggest-menu]');
        const suggest = app.querySelector('.nsit-buy-model-suggest');
        if (!menu || !suggest) return;
        menu.innerHTML = records.length
          ? records.map((record, index) => `<button type="button" class="nsit-model-suggestion" data-nsit-buy-model-suggestion="${index}"><strong>${escapeHtml(record.model)}</strong><small>@${escapeHtml(record.submittedByNickname)}</small><span class="nsit-model-suggestion-vendor">${escapeHtml(record.vendor)}</span><span class="nsit-model-suggestion-spec">${escapeHtml(record.cpu)} · ${escapeHtml(record.memory)} · ${escapeHtml(record.disk)}</span><span class="nsit-model-suggestion-network">流量 ${escapeHtml(record.traffic)} · 带宽 ${escapeHtml(record.bandwidth)}</span></button>`).join('')
          : '<p class="nsit-model-suggest-empty">未匹配到配置，直接输入即可</p>';
        app._nsitBuyModelSuggestions = records;
        suggest.classList.add('is-open');
      } catch (error) {
        if (error.name !== 'AbortError' && app._nsitBuyModelSearchSignature === signature) closeBuyModelSuggestions(app);
      }
    }, 300);
  }

  function applyBuyModelSuggestion(app, record) {
    [['buyVendor', 'vendor'], ['buyModel', 'model'], ['buyCpu', 'cpu'], ['buyMemory', 'memory'], ['buyDisk', 'disk'], ['buyBandwidth', 'bandwidth'], ['buyTraffic', 'traffic'], ['buyRenewalCycle', 'renewalCycle'], ['buyRenewalAmount', 'renewalAmount'], ['buyRenewalCurrency', 'currency']].forEach(([name, key]) => {
      const control = app.querySelector(`[name="${name}"]`);
      if (control) control.value = record[key] || '';
    });
    refreshVendorPicker(app.querySelector('#nsit-buy-form .nsit-vendor-picker'));
    closeBuyModelSuggestions(app);
    refreshBuyTitle(app); saveBuyDraft(app);
  }

  function saveBuyDraft(app) {
    try { localStorage.setItem(BUY_STORAGE_KEY, JSON.stringify(buyFormValues(app))); } catch (_) { /* 存储不可用时忽略 */ }
  }

  function restoreBuyDraft(app) {
    let draft = {};
    try {
      draft = JSON.parse(localStorage.getItem(BUY_STORAGE_KEY) || '{}');
      Object.entries(draft).forEach(([name, value]) => {
        if (name === 'buyTags') return;
        const controls = app.querySelectorAll(`[name="${CSS.escape(name)}"]`);
        controls.forEach((control) => {
          if (control.type === 'radio') control.checked = control.value === value;
          else control.value = value;
        });
      });
    } catch (_) { /* 无效草稿时忽略 */ }
    const savedTags = Array.isArray(draft.buyTags) ? draft.buyTags : [];
    app.querySelectorAll('[name="buyTags"]').forEach((input) => { input.checked = savedTags.includes(input.value); });
    const tg = app.querySelector('[name="buyTgContact"]');
    if (tg && !tg.value) tg.value = personalSettings().tgContact;
    syncBuyPriceInputs(app); refreshBuyTitle(app);
  }

  function buyMarkdown(values) {
    const pair = (label, value) => String(value || '').trim() ? `- ${label}：${String(value).trim()}` : '';
    const tg = String(values.buyTgContact || '').trim();
    const tgContact = /^https?:\/\/\S+$/i.test(tg) ? `[${tg}](${tg})` : tg;
    const target = [values.buyVendor, values.buyModel].map((value) => String(value || '').trim()).filter(Boolean).join(' ');
    const config = [['CPU', values.buyCpu], ['内存', values.buyMemory], ['硬盘', values.buyDisk], ['带宽', values.buyBandwidth], ['流量', values.buyTraffic]].filter(([, value]) => String(value || '').trim()).map(([label, value]) => `${label}：${String(value).trim()}`).join('，');
    const renewal = [values.buyRenewalAmount ? `${currencySymbol(values.buyRenewalCurrency)}${values.buyRenewalAmount}（${values.buyRenewalCurrency}）` : '', values.buyRenewalCycle].filter(Boolean).join(' / ');
    const contactTags = (values.buyTags || []).filter((tag) => BUY_TAG_GROUPS[tag] === 'contact');
    const transactionTags = (values.buyTags || []).filter((tag) => BUY_TAG_GROUPS[tag] !== 'contact');
    const lines = [pair('目标机器', target), pair('目标配置', config), pair('续费金额 / 周期', renewal), pair('收购价格', buyPriceText(values)), transactionTags.length ? `- 交易要求：${transactionTags.join('、')}` : ''].filter(Boolean);
    const parts = [`## 收购信息\n${lines.join('\n')}`];
    const contacts = [tgContact ? `- TG 联系：${tgContact}` : '', ...contactTags.map((tag) => `- ${tag}`)].filter(Boolean);
    if (contacts.length) parts.push(`## 联系方式\n${contacts.join('\n')}`);
    if (String(values.buyPostRemarks || '').trim()) parts.push(`## 备注\n${String(values.buyPostRemarks).trim()}`);
    return parts.join('\n\n');
  }

  function fillBuyPost(app) {
    const values = buyFormValues(app);
    const hasTarget = ['buyVendor', 'buyModel', 'buyCpu', 'buyMemory', 'buyDisk', 'buyBandwidth', 'buyTraffic'].some((name) => String(values[name] || '').trim());
    const price = buyPriceText(values);
    const status = app.querySelector('[data-nsit-buy-status]');
    const showValidation = (name, message) => {
      const field = app.querySelector(`[name="${name}"]`);
      status.textContent = message;
      if (!field) return;
      field.setCustomValidity(message);
      field.reportValidity();
      field.focus();
    };
    app.querySelectorAll('#nsit-buy-form input, #nsit-buy-form textarea').forEach((field) => field.setCustomValidity(''));
    if (!hasTarget) { showValidation('buyVendor', '请至少填写厂商、型号或目标配置。'); return; }
    if (Boolean(String(values.buyRenewalCycle || '').trim()) !== Boolean(String(values.buyRenewalAmount || '').trim())) {
      showValidation(values.buyRenewalCycle ? 'buyRenewalAmount' : 'buyRenewalCycle', '续费周期和续费金额请同时填写，或同时留空。');
      return;
    }
    if (!price) { showValidation(`buyPriceValue-${values.buyPriceMode}`, '请填写收购方式对应的金额或折数。'); return; }
    const title = values.buyPostTitle.trim() || suggestedBuyTitle(values);
    const titleField = document.querySelector('#mde-title');
    if (title && titleField) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(titleField, title);
      titleField.dispatchEvent(new Event('input', { bubbles: true }));
      titleField.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const didFill = setEditorContent(app, buyMarkdown(values));
    if (didFill) { selectTradeCategory(); app.classList.remove('nsit-buy-open'); app.querySelector('.nsit-buy-modal').setAttribute('aria-hidden', 'true'); }
    status.textContent = didFill ? '已回填标题和 Markdown；请检查后手动发布。' : '未找到 NodeSeek 正文编辑器，请刷新页面后重试。';
  }

  function markdown(values, cardMarkdown = '', rate = null) {
    const result = calculation(values);
    const pair = (label, value) => value ? `- ${label}：${value}` : '';
    const tgContact = (value) => /^https?:\/\/\S+$/i.test(String(value || '').trim()) ? `[${String(value).trim()}](${String(value).trim()})` : value;
    const basic = [[values.vendor, values.model].filter(Boolean).join(' ') ? `- 厂商&型号：${[values.vendor, values.model].filter(Boolean).join(' ')}` : '', [['CPU', values.cpu], ['内存', values.memory], ['硬盘', values.disk], ['带宽', values.bandwidth], ['流量', trafficDisplay(values)]].filter(([, value]) => value).map(([label, value]) => `${label}：${value}`).join('，') ? `- 配置：${[['CPU', values.cpu], ['内存', values.memory], ['硬盘', values.disk], ['带宽', values.bandwidth], ['流量', trafficDisplay(values)]].filter(([, value]) => value).map(([label, value]) => `${label}：${value}`).join('，')}` : ''].filter(Boolean);
    const renewalFields = personalSettings().renewalFields;
    const renewal = [
      renewalFields.includes('renewal') && (values.renewalAmount || values.renewalCycle) ? `- 续费金额 / 周期：${[values.renewalAmount ? `${currencySymbol(values.currency)}${formatAmount(values.renewalAmount)}（${values.currency}）` : '', values.renewalCycle].filter(Boolean).join(' / ')}` : '',
      renewalFields.includes('expiryDate') ? pair('到期日期', values.expiryDate) : '',
      renewalFields.includes('tradeDate') ? pair('交易日期', values.tradeDate) : '',
    ].filter(Boolean);
    if (renewalFields.includes('remainingValue') && result && rate) {
      const cnyValue = result.value * rate.rate;
      const originalValue = `${currencySymbol(values.currency)}${result.value.toFixed(2)}`;
      const calculation = `¥${cnyValue.toFixed(2)}`;
      const detail = currencyCode(values.currency) === 'CNY'
        ? `（剩余 ${result.daysLeft} 天，${cyclesLeftText(result)}）`
        : ` = ${originalValue} × ${rate.rate.toFixed(4)}（剩余 ${result.daysLeft} 天，${cyclesLeftText(result)}）`;
      renewal.push(`- 剩余价值：${calculation}${detail}`);
    } else if (renewalFields.includes('remainingValue') && result) {
      renewal.push(`- 剩余价值：${currencySymbol(values.currency)}${result.value.toFixed(2)}（剩余 ${result.daysLeft} 天，${cyclesLeftText(result)}）`);
    }
    const askingPrice = effectiveAskingPrice(values, rate);
    if (Number.isFinite(askingPrice)) renewal.push(`- 预出价格：¥${askingPrice.toFixed(2)}（人民币）`);
    if (cardMarkdown) renewal.push(cardMarkdown);
    const transfer = values.transferTags.map((tag) => `- ${tag}`);
    const reports = [values.nqUrl ? `- [NQ 地址](${values.nqUrl})` : '', values.tqUrl ? `- [TQ 地址](${values.tqUrl})` : '', pair('TG 联系', tgContact(values.tgContact))].filter(Boolean);
    const parts = [];
    if (basic.length) parts.push(`## 基本信息\n${basic.join('\n')}`);
    if (renewal.length) parts.push(`## 续费与价值\n${renewal.join('\n')}`);
    if (transfer.length) parts.push(`## 转让信息\n${transfer.join('\n')}`);
    if (reports.length) parts.push(`## 测试报告\n${reports.join('\n')}`);
    const remarks = String(values.remarks || '').trim();
    if (remarks) parts.push(`## 单机备注\n${remarks}`);
    const postRemarks = String(values.postRemarks || '').trim();
    if (postRemarks) parts.push(`## 整贴备注\n${postRemarks}`);
    return parts.join('\n\n');
  }

  function tableMarkdown(values, app, cardMarkdown) {
    const result = calculation(values);
    const rate = activeRate(app);
    const remaining = tableValueAndExpiry(values, rate);
    const vendorModel = [values.vendor, values.model].filter(Boolean).join(' · ');
    const spec = [values.cpu, values.memory, values.disk].filter(Boolean).join('/');
    const network = [values.bandwidth, trafficDisplay(values)].filter(Boolean).join('/');
    const renewal = tableRenewalInfo(values);
    const reports = [values.nqUrl ? `[NQ](${values.nqUrl})` : '', values.tqUrl ? `[TQ](${values.tqUrl})` : ''].filter(Boolean).join(' / ');
    const askingPrice = effectiveAskingPrice(values, rate);
    const remainingCny = result && rate ? result.value * rate.rate : null;
    let price = Number.isFinite(askingPrice) ? `总价 ¥${askingPrice.toFixed(2)}` : '—';
    if (Number.isFinite(askingPrice) && Number.isFinite(remainingCny)) {
      if (remainingCny === 0) price += ` · 溢价 ¥${askingPrice.toFixed(2)}`;
      else if (askingPrice > remainingCny) price += ` · 溢价 ¥${(askingPrice - remainingCny).toFixed(2)}`;
      else if (askingPrice === remainingCny) price = `剩余价值 ¥${askingPrice.toFixed(2)} 出`;
      else price += ` · ${(askingPrice / remainingCny * 10).toFixed(1)} 折`;
    }
    const hasReports = Boolean(values.nqUrl || values.tqUrl);
    const table = hasReports
      ? `| 厂商&型号 | CPU/内存/硬盘 | 带宽/流量 | 续费信息 | 剩余价值/到期时间 | 测试报告 | 价格 |\n| --- | --- | --- | --- | --- | --- | --- |\n| ${vendorModel} | ${spec} | ${network} | ${renewal} | ${remaining}/${values.expiryDate || '—'} | ${reports} | ${price} |`
      : `| 厂商&型号 | CPU/内存/硬盘 | 带宽/流量 | 续费信息 | 剩余价值/到期时间 | 价格 |\n| --- | --- | --- | --- | --- | --- |\n| ${vendorModel} | ${spec} | ${network} | ${renewal} | ${remaining}/${values.expiryDate || '—'} | ${price} |`;
    const tgContact = (value) => /^https?:\/\/\S+$/i.test(String(value || '').trim()) ? `[${String(value).trim()}](${String(value).trim()})` : value;
    const other = [values.transferTags.length ? `- 转让信息：${values.transferTags.join('、')}` : '', values.tgContact ? `- TG 联系：${tgContact(values.tgContact)}` : '', String(values.remarks || '').trim() ? `- 单机备注：${String(values.remarks).trim()}` : '', String(values.postRemarks || '').trim() ? `- 整贴备注：${String(values.postRemarks).trim()}` : ''].filter(Boolean);
    return [`## 基础信息\n${table}`, cardMarkdown ? `## 剩余价值\n${cardMarkdown}` : '', other.length ? `## 其他信息\n${other.join('\n')}` : ''].filter(Boolean).join('\n\n');
  }

  function textMarkdownForMachines(machines, app, cards, shared) {
    const tgContact = (value) => /^https?:\/\/\S+$/i.test(String(value || '').trim()) ? `[${String(value).trim()}](${String(value).trim()})` : value;
    if (machines.length === 1) {
      const other = [shared.tgContact ? `## 联系方式\n- TG 联系：${tgContact(shared.tgContact)}` : '', String(shared.postRemarks || '').trim() ? `## 整贴备注\n${String(shared.postRemarks).trim()}` : ''].filter(Boolean);
      return [markdown(machines[0], cards[0] || '', rateForValues(app, machines[0])), ...other].join('\n\n').replace(/^## /gm, '# ');
    }
    const blocks = machines.map((machine, index) => {
      const machineName = [machine.vendor, machine.model].filter(Boolean).join(' ');
      return `# #${index + 1} ${machineName}\n\n${markdown(machine, cards[index] || '', rateForValues(app, machine))}`;
    });
    const other = [shared.tgContact ? `## 联系方式\n- TG 联系：${tgContact(shared.tgContact)}` : '', String(shared.postRemarks || '').trim() ? `## 整贴备注\n${String(shared.postRemarks).trim()}` : ''].filter(Boolean);
    return [...blocks, ...other].filter(Boolean).join('\n\n---\n\n');
  }

  function tableMarkdownForMachines(machines, app, cards, shared) {
    if (machines.length === 1) return tableMarkdown({ ...machines[0], tgContact: shared.tgContact, postRemarks: shared.postRemarks }, app, cards[0] || '');
    const hasReports = machines.some((machine) => machine.nqUrl || machine.tqUrl);
    const rows = machines.map((values, index) => {
      const result = calculation(values);
      const rate = rateForValues(app, values);
      const remaining = tableValueAndExpiry(values, rate);
      const vendorModel = [values.vendor, values.model].filter(Boolean).join(' · ');
      const spec = [values.cpu, values.memory, values.disk].filter(Boolean).join('/');
      const network = [values.bandwidth, trafficDisplay(values)].filter(Boolean).join('/');
      const renewal = tableRenewalInfo(values);
      const reports = [values.nqUrl ? `[NQ](${values.nqUrl})` : '', values.tqUrl ? `[TQ](${values.tqUrl})` : ''].filter(Boolean).join(' / ');
      const askingPrice = effectiveAskingPrice(values, rate);
      const remainingCny = result && rate ? result.value * rate.rate : null;
      let price = Number.isFinite(askingPrice) ? `总价 ¥${askingPrice.toFixed(2)}` : '—';
      if (Number.isFinite(askingPrice) && Number.isFinite(remainingCny)) {
        if (remainingCny === 0) price += ` · 溢价 ¥${askingPrice.toFixed(2)}`;
        else if (askingPrice > remainingCny) price += ` · 溢价 ¥${(askingPrice - remainingCny).toFixed(2)}`;
        else if (askingPrice === remainingCny) price = `剩余价值 ¥${askingPrice.toFixed(2)} 出`;
        else price += ` · ${(askingPrice / remainingCny * 10).toFixed(1)} 折`;
      }
      return hasReports
        ? `| #${index + 1} | ${vendorModel} | ${spec} | ${network} | ${renewal} | ${remaining}/${values.expiryDate || '—'} | ${reports} | ${price} |`
        : `| #${index + 1} | ${vendorModel} | ${spec} | ${network} | ${renewal} | ${remaining}/${values.expiryDate || '—'} | ${price} |`;
    });
    const table = hasReports
      ? `| 编号 | 厂商&型号 | CPU/内存/硬盘 | 带宽/流量 | 续费信息 | 剩余价值/到期时间 | 测试报告 | 价格 |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n${rows.join('\n')}`
      : `| 编号 | 厂商&型号 | CPU/内存/硬盘 | 带宽/流量 | 续费信息 | 剩余价值/到期时间 | 价格 |\n| --- | --- | --- | --- | --- | --- | --- |\n${rows.join('\n')}`;
    const notes = machines.flatMap((machine, index) => {
      const reference = `#${index + 1} ${[machine.vendor, machine.model].filter(Boolean).join(' ')}`;
      return [
      machine.transferTags?.length ? `- ${reference} 转让信息：${machine.transferTags.join('、')}` : '',
      String(machine.remarks || '').trim() ? `- ${reference} 单机备注：${String(machine.remarks).trim()}` : '',
      ];
    }).filter(Boolean);
    const tgContact = (value) => /^https?:\/\/\S+$/i.test(String(value || '').trim()) ? `[${String(value).trim()}](${String(value).trim()})` : value;
    const other = [shared.tgContact ? `- TG 联系：${tgContact(shared.tgContact)}` : '', ...notes, String(shared.postRemarks || '').trim() ? `- 整贴备注：${String(shared.postRemarks).trim()}` : ''].filter(Boolean);
    return [`## 基础信息\n${table}`, cards.filter(Boolean).length ? `## 剩余价值\n${cards.filter(Boolean).join('\n\n')}` : '', other.length ? `## 其他信息\n${other.join('\n')}` : ''].filter(Boolean).join('\n\n');
  }

  function saveDraft(app) {
    const values = formValues(app);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
    const tgContact = String(values.tgContact || '').trim();
    if (tgContact) localStorage.setItem(TG_CONTACT_KEY, tgContact);
  }

  function restoreDraft(app) {
    try {
      const draft = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      Object.entries(draft).forEach(([name, value]) => {
        if (name === 'transferTags' && Array.isArray(value)) {
          value.forEach((tag) => {
            const control = app.querySelector(`[name="transferTags"][value="${CSS.escape(tag)}"]`);
            if (control) control.checked = true;
          });
          return;
        }
        const control = app.querySelector(`[name="${CSS.escape(name)}"]`);
        // 老草稿里存的是空值时，回落到字段默认项（比如续费周期默认月付），别把默认值冲掉。
        if (control) control.value = value || MACHINE_FIELD_DEFAULTS[name] || '';
      });
    } catch (_) { /* 无效草稿时忽略 */ }
    try {
      const tgContact = localStorage.getItem(TG_CONTACT_KEY)?.trim();
      const control = app.querySelector('[name="tgContact"]');
      if (tgContact && control) control.value = tgContact;
    } catch (_) { /* 存储不可用时忽略 */ }
  }

  function restoreCardToggle(app) {
    try {
      const saved = localStorage.getItem(CARD_TOGGLE_KEY);
      if (saved !== null) app.querySelector('[name="generateCard"]').checked = saved === 'true';
    } catch (_) { /* 存储不可用时使用默认勾选 */ }
  }

  function editorTarget(app) {
    if (app._nsitEditor?.isConnected) return app._nsitEditor;
    return document.querySelector('#editor-body') || Array.from(document.querySelectorAll('.CodeMirror')).find((element) => !app.contains(element)) || null;
  }

  function editorContent(app) {
    const target = editorTarget(app);
    const codeMirror = target?.matches?.('.CodeMirror') ? target : target?.querySelector?.('.CodeMirror');
    if (codeMirror?.CodeMirror && typeof codeMirror.CodeMirror.getValue === 'function') return codeMirror.CodeMirror.getValue();
    const textarea = target?.matches?.('textarea') ? target : target?.querySelector?.('textarea') || Array.from(document.querySelectorAll('#mde-title ~ textarea, textarea')).find((element) => !app.contains(element));
    return textarea?.value || '';
  }

  function sectionContent(content, heading) {
    const match = content.match(new RegExp(`^#{1,2} ${heading}\\s*\\n([\\s\\S]*?)(?=^#{1,2}\\s|$(?![\\s\\S]))`, 'm'));
    return match ? match[1].trim() : '';
  }

  function valueFromMarkdown(content, label) {
    const match = content.match(new RegExp(`^- ${label}：[ \\t]*(.+)$`, 'm'));
    return match ? match[1].trim() : '';
  }

  function splitVendorModel(value) {
    const source = String(value || '').trim();
    const vendor = OPTIONS.vendors.find((item) => source === item || source.startsWith(`${item} `));
    if (vendor) return { vendor, model: source.slice(vendor.length).trim() };
    const [fallbackVendor = '', ...model] = source.split(/\s+/);
    return { vendor: fallbackVendor, model: model.join(' ') };
  }

  function currencyFromSymbol(symbol) {
    return Object.keys(CURRENCY_CODES).find((currency) => currencySymbol(currency) === symbol) || 'USD 美元';
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function textMachineFromMarkdown(content, app) {
    const machine = { currency: 'USD 美元', tradeDate: today(), transferTags: [] };
    const basic = sectionContent(content, '基本信息');
    const renewal = sectionContent(content, '续费与价值');
    const reports = sectionContent(content, '测试报告');
    Object.assign(machine, splitVendorModel(valueFromMarkdown(basic, '厂商&型号')));
    const config = valueFromMarkdown(basic, '配置');
    [['cpu', 'CPU'], ['memory', '内存'], ['disk', '硬盘'], ['bandwidth', '带宽'], ['traffic', '流量']].forEach(([name, label]) => {
      const match = config.match(new RegExp(`${label}：([^，\\n]+)`));
      if (match) {
        const traffic = match[1].trim();
        if (name === 'traffic') {
          const remaining = traffic.match(/^(.*?)（剩余：(.+)）$/);
          machine.traffic = (remaining?.[1] || traffic).trim();
          if (remaining) machine.remainingTraffic = remaining[2].trim();
        } else machine[name] = traffic;
      }
    });
    ['renewalCycle', 'expiryDate', 'tradeDate'].forEach((name) => {
      const label = fields.find(([fieldName]) => fieldName === name)?.[1];
      machine[name] = valueFromMarkdown(renewal, label) || machine[name];
    });
    const amount = valueFromMarkdown(renewal, '续费金额');
    const amountMatch = amount.match(/^(.+?)([\d.]+)（(.+?)）$/);
    if (amountMatch) { machine.renewalAmount = amountMatch[2]; machine.currency = amountMatch[3]; }
    const asking = valueFromMarkdown(renewal, '预出价格').match(/¥([\d.]+)/);
    if (asking) machine.askingPrice = asking[1];
    [['nqUrl', 'NQ 地址'], ['tqUrl', 'TQ 地址']].forEach(([name, label]) => { machine[name] = valueFromMarkdown(reports, label); });
    const transfer = sectionContent(content, '转让信息');
    machine.transferTags = Array.from(app.querySelectorAll('[name="transferTags"]'), (control) => control.value)
      .filter((tag) => new RegExp(`^- ${tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm').test(transfer));
    machine.remarks = sectionContent(content, '单机备注') || sectionContent(content, '备注');
    return machine;
  }

  function tableMachinesFromMarkdown(content, app) {
    const rows = content.split('\n').filter((line) => /^\|\s*#\d+\s*\|/.test(line));
    const hasReports = /^\|\s*编号\s*\|.*\|\s*测试报告\s*\|/m.test(content);
    return rows.map((row, index) => {
      const cells = row.split('|').slice(1, -1).map((cell) => cell.trim());
      const machine = { currency: 'USD 美元', tradeDate: today(), transferTags: [] };
      const vendorModel = cells[1].split(/\s*·\s*|<br\s*\/?>/i).map((value) => value.trim());
      machine.vendor = vendorModel[0] || '';
      machine.model = vendorModel[1] || '';
      [machine.cpu, machine.memory, machine.disk] = (cells[2] || '').split('/').map((value) => value.trim());
      [machine.bandwidth, machine.traffic] = (cells[3] || '').split('/').map((value) => value.trim());
      const remainingTraffic = String(machine.traffic || '').match(/^(.*?)（剩余：(.+)）$/);
      if (remainingTraffic) {
        machine.traffic = remainingTraffic[1].trim();
        machine.remainingTraffic = remainingTraffic[2].trim();
      }
      const renewal = (cells[4] || '').match(/^(.+?)([\d.]+)\/(.+)$/);
      if (renewal) {
        machine.currency = currencyFromSymbol(renewal[1]);
        machine.renewalAmount = renewal[2];
        machine.renewalCycle = renewal[3];
      }
      machine.expiryDate = (cells[5] || '').split('/').pop().trim();
      const reports = hasReports ? cells[6] || '' : '';
      machine.nqUrl = reports.match(/\[NQ\]\(([^)]+)\)/)?.[1] || '';
      machine.tqUrl = reports.match(/\[TQ\]\(([^)]+)\)/)?.[1] || '';
      machine.askingPrice = (cells[hasReports ? 7 : 6] || '').match(/(?:总价|剩余价值)\s*¥([\d.]+)/)?.[1] || '';
      const reference = `#${index + 1} ${[machine.vendor, machine.model].filter(Boolean).join(' ')}`;
      const transfer = content.match(new RegExp(`^- ${escapeRegExp(reference)} 转让信息：[ \\t]*(.+)$`, 'm'))?.[1] || '';
      machine.transferTags = Array.from(app.querySelectorAll('[name="transferTags"]'), (control) => control.value)
        .filter((tag) => transfer.split('、').includes(tag));
      machine.remarks = content.match(new RegExp(`^- ${escapeRegExp(reference)} 单机备注：[ \\t]*(.+)$`, 'm'))?.[1] || '';
      return machine;
    }).filter(machineReady);
  }

  function restoreFromEditor(app) {
    const content = editorContent(app);
    const blocks = content.split(/^#{1,2} #\d+(?: [^\n]*)?\s*$/m).slice(1)
      .map((block) => block.split(/^---\s*$/m)[0].trim()).filter(Boolean);
    const machines = blocks.length ? blocks.map((block) => textMachineFromMarkdown(block, app)).filter(machineReady) : tableMachinesFromMarkdown(content, app);
    if (machines.length) {
      app._nsitMachines = machines;
      app._nsitActiveMachine = 0;
      applyMachine(app, machines[0]);
      const setSharedValue = (name, value) => {
        const control = app.querySelector(`[name="${CSS.escape(name)}"]`);
        if (control && value) control.value = value;
      };
      setSharedValue('tgContact', valueFromMarkdown(sectionContent(content, '联系方式'), 'TG 联系'));
      setSharedValue('postRemarks', sectionContent(content, '整贴备注'));
      const title = document.querySelector('#mde-title')?.value.trim();
      if (title) setSharedValue('postTitle', title);
      renderMachineTabs(app); refreshCard(app); refreshPricePreview(app); refreshRemainingTrafficValidity(app); saveDraft(app);
      return true;
    }
    if (!/^#{1,2} (基本信息|续费与价值|转让信息|测试报告|单机备注|整贴备注)$/m.test(content)) return false;
    const basic = sectionContent(content, '基本信息');
    const renewal = sectionContent(content, '续费与价值');
    const reports = sectionContent(content, '测试报告');
    const setValue = (name, value) => {
      const control = app.querySelector(`[name="${CSS.escape(name)}"]`);
      if (control && value) control.value = value;
    };
    [['vendor', '厂商'], ['model', '型号'], ['cpu', 'CPU'], ['memory', '内存'], ['disk', '硬盘'], ['bandwidth', '带宽']].forEach(([name, label]) => setValue(name, valueFromMarkdown(basic, label)));
    const traffic = valueFromMarkdown(basic, '流量');
    const remainingTraffic = traffic.match(/^(.*?)（剩余：(.+)）$/);
    setValue('traffic', (remainingTraffic?.[1] || traffic).trim());
    if (remainingTraffic) setValue('remainingTraffic', remainingTraffic[2].trim());
    [['renewalCycle', '续费周期'], ['expiryDate', '到期日期'], ['tradeDate', '交易日期'], ['nqUrl', 'NQ 地址'], ['tqUrl', 'TQ 地址'], ['tgContact', 'TG 联系']].forEach(([name, label]) => setValue(name, valueFromMarkdown(name === 'nqUrl' || name === 'tqUrl' || name === 'tgContact' ? reports : renewal, label)));
    const amount = valueFromMarkdown(renewal, '续费金额');
    const amountMatch = amount.match(/^(.+?)([\d.]+)（(.+?)）$/);
    if (amountMatch) { setValue('renewalAmount', amountMatch[2]); setValue('currency', amountMatch[3]); }
    const asking = valueFromMarkdown(renewal, '预出价格').match(/¥([\d.]+)/);
    if (asking) setValue('askingPrice', asking[1]);
    const transfer = sectionContent(content, '转让信息');
    app.querySelectorAll('[name="transferTags"]').forEach((control) => { control.checked = new RegExp(`^- ${control.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm').test(transfer); });
    setValue('remarks', sectionContent(content, '单机备注') || sectionContent(content, '备注'));
    setValue('postRemarks', sectionContent(content, '整贴备注'));
    const title = document.querySelector('#mde-title')?.value.trim();
    if (title) setValue('postTitle', title);
    refreshCard(app); refreshPricePreview(app); refreshRemainingTrafficValidity(app); refreshTitle(app); saveDraft(app);
    return true;
  }

  function setEditorContent(app, content) {
    const target = editorTarget(app);
    const codeMirror = target?.matches?.('.CodeMirror') ? target : target?.querySelector?.('.CodeMirror');
    if (codeMirror && codeMirror.CodeMirror && typeof codeMirror.CodeMirror.setValue === 'function') {
      codeMirror.CodeMirror.setValue(content);
      codeMirror.CodeMirror.focus();
      return true;
    }
    const textarea = target?.matches?.('textarea') ? target : target?.querySelector?.('textarea') || Array.from(document.querySelectorAll('#mde-title ~ textarea, textarea')).find((element) => !app.contains(element));
    if (!textarea) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(textarea, content);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function insertEditorText(app, text) {
    const content = String(text || '').trim();
    if (!content) return false;
    const target = editorTarget(app);
    const codeMirror = target?.matches?.('.CodeMirror') ? target : target?.querySelector?.('.CodeMirror');
    if (codeMirror?.CodeMirror && typeof codeMirror.CodeMirror.replaceSelection === 'function') {
      codeMirror.CodeMirror.replaceSelection(content);
      codeMirror.CodeMirror.focus();
      return true;
    }
    const textarea = target?.matches?.('textarea') ? target : target?.querySelector?.('textarea') || Array.from(document.querySelectorAll('#mde-title ~ textarea, textarea')).find((element) => !app.contains(element));
    if (!textarea) return false;
    const current = textarea.value;
    const start = Number.isInteger(textarea.selectionStart) ? textarea.selectionStart : current.length;
    const end = Number.isInteger(textarea.selectionEnd) ? textarea.selectionEnd : start;
    const next = `${current.slice(0, start)}${content}${current.slice(end)}`;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(textarea, next);
    textarea.focus();
    if (typeof textarea.setSelectionRange === 'function') textarea.setSelectionRange(start + content.length, start + content.length);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function selectTradeCategory() {
    const category = document.querySelector('#category');
    if (!category || category.value === 'trade') return;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(category, 'trade');
    category.dispatchEvent(new Event('input', { bubbles: true }));
    category.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function setStatus(app, message) {
    app.querySelector('.nsit-status').textContent = message;
  }

  function setGenerating(app, generating) {
    app.classList.toggle('nsit-generating', generating);
    app.querySelector('.nsit-generation-loading')?.setAttribute('aria-hidden', String(!generating));
    app.querySelectorAll('[data-action="fill"], [data-action="fill-table"]').forEach((button) => {
      button.disabled = generating;
    });
  }

  function missingRequiredMachineField(machine) {
    return MACHINE_FIELDS.find((name) => !OPTIONAL_FIELDS.has(name) && !String(machine[name] || '').trim()) || '';
  }

  function hasSalePrice(machine) {
    return Number.isFinite(parsePrice(machine.askingPrice)) || Number.isFinite(parsePrice(machine.askingPremium));
  }

  function machineFieldLabel(name) {
    if (name === 'askingPrice') return '预出总价或预出溢价';
    return fields.find(([fieldName]) => fieldName === name)?.[1] || name;
  }

  function closeModal(app) {
    app.classList.remove('nsit-open');
    app.querySelector('.nsit-modal').setAttribute('aria-hidden', 'true');
  }

  // 汇率计算默认收起来（只留标题那一行），点标题展开；展开时宽屏下弹窗变回两栏。
  function setCalcConvertOpen(app, open) {
    const dialog = app.querySelector('.nsit-calc-dialog');
    if (dialog) {
      if (open) dialog.dataset.nsitConvert = 'open';
      else delete dialog.dataset.nsitConvert;
    }
    app.querySelectorAll('[data-action="toggle-calc-convert"]').forEach((toggle) => toggle.setAttribute('aria-expanded', String(open)));
  }

  function openCalcModal(app) {
    setCalcStatus(app, '');
    setCalcConvertOpen(app, false);
    app.classList.add('nsit-calc-open');
    app.querySelector('.nsit-calc-modal')?.setAttribute('aria-hidden', 'false');
    ensureRateTable(app);
  }

  function closeCalcModal(app) {
    app.classList.remove('nsit-calc-open');
    app.querySelector('.nsit-calc-modal')?.setAttribute('aria-hidden', 'true');
    setCalcStatus(app, '');
  }

  // 计算器里上传图片时借用出鸡那套遮罩 loading，只是挂在计算器弹窗上。
  function setCalcGenerating(app, generating) {
    app.classList.toggle('nsit-calc-generating', generating);
    app.querySelector('.nsit-calc-loading')?.setAttribute('aria-hidden', String(!generating));
  }

  function catalogApiUrl(path, params = null) {
    if (!MACHINE_CATALOG_API_URL) return '';
    const url = new URL(path, MACHINE_CATALOG_API_URL.replace(/\/$/, '') + '/');
    if (params) Object.entries(params).forEach(([name, value]) => {
      if (String(value || '').trim()) url.searchParams.set(name, value);
    });
    return url.toString();
  }

  function keywordLength(value) {
    return Array.from(String(value || '').trim()).length;
  }

  async function catalogRequest(path, options = {}) {
    const url = catalogApiUrl(path);
    if (!url) throw new Error('共享配置服务尚未配置');
    const response = await fetch(url, options);
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || `请求失败（HTTP ${response.status}）`);
    return data;
  }

  function machineConfig(machine) {
    return Object.fromEntries(MACHINE_CATALOG_FIELDS.map((name) => [name, String(machine[name] || '').trim()]));
  }

  function machineConfigComplete(machine) {
    return MACHINE_CATALOG_FIELDS.every((name) => machine[name]);
  }

  function currentNodeSeekNickname() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const memberName = pageWindow.__config__?.user?.member_name;
    if (typeof memberName === 'string' && memberName.trim() && memberName.trim().length <= 64) return memberName.trim();
    const selectors = ['[data-user-nickname]', '[data-username]', '.navbar .username', '.user-menu .username', 'a[href^="/u/"]'];
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      const nickname = element?.dataset.userNickname || element?.dataset.username || element?.textContent?.trim();
      if (nickname && nickname.length <= 64) return nickname;
    }
    return '';
  }

  function mergeRepliedComments(payload) {
    if (!payload?.success || !Array.isArray(payload.comments)) return;
    const storageKey = repliedPostsStorageKey();
    if (!storageKey) return;
    let posts = {};
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) posts = saved;
    } catch (_) { /* 损坏或不可用的本地存储直接从空记录开始 */ }

    let changed = false;
    payload.comments.forEach((comment) => {
      const postId = Number(comment?.post_id);
      const floorId = Number(comment?.floor_id);
      if (!Number.isInteger(postId) || postId <= 0 || !Number.isInteger(floorId) || floorId <= 0) return;
      const key = String(postId);
      const floors = Array.isArray(posts[key]) ? posts[key].filter((floor) => Number.isInteger(floor) && floor >= 0) : [];
      if (!floors.includes(floorId)) {
        floors.push(floorId);
        posts[key] = floors.sort((left, right) => left - right);
        changed = true;
      }
    });
    if (changed) {
      try { localStorage.setItem(storageKey, JSON.stringify(posts)); } catch (_) { /* 存储不可用时忽略 */ }
      renderRepliedPostMenu();
      renderRepliedPostLabels();
    }
  }

  function currentPostId() {
    const match = location.pathname.match(/(?:^|\/)post-(\d+)(?:-|$)|(?:^|\/)post\/(\d+)(?:\/|$)/);
    return match?.[1] || match?.[2] || '';
  }

  function currentPostPage() {
    return Number(location.pathname.match(/\/post-\d+-(\d+)(?:\/|$)/)?.[1] || 1);
  }

  function currentNodeSeekUserId() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const configuredId = pageWindow.__config__?.user?.member_id || pageWindow.__config__?.user?.id;
    if (/^\d+$/.test(String(configuredId || ''))) return String(configuredId);
    const href = document.querySelector('.Username[href^="/space/"]')?.getAttribute('href') || '';
    return href.match(/^\/space\/(\d+)/)?.[1] || '';
  }

  function tradePostContext() {
    const postId = currentPostId();
    const titleElement = document.querySelector('.post-title');
    const firstFloor = document.querySelector('.content-item[id="0"]')
      || Array.from(document.querySelectorAll('.content-item')).find((item) => item.querySelector('.floor-link[href="#0"]'));
    const title = titleElement?.textContent?.trim() || '';
    const ownId = currentNodeSeekUserId();
    const authorHref = firstFloor?.querySelector('a.author-name[href^="/space/"], a[href^="/space/"]')?.getAttribute('href') || '';
    const categoryHref = firstFloor?.querySelector('.content-category a')?.getAttribute('href') || '';
    const authorId = authorHref.match(/^\/space\/(\d+)/)?.[1] || '';
    if (!postId || !title || !firstFloor || !ownId || authorId !== ownId || !/\/categories\/trade(?:[?#]|$)/.test(categoryHref)) return null;
    const status = title.match(/[【\[]\s*(已出|不出了|不出|出|已收|不收了|不收|收)\s*[】\]]/)?.[1] || '';
    const type = status.includes('收') || (!status && title.includes('收')) ? 'buy' : title.includes('出') ? 'sell' : '';
    if (!type) return null;
    return { firstFloor, titleElement, title, type };
  }

  function tradeTitleWithStatus(title, status) {
    const base = String(title || '').trim().replace(/^[【\[]\s*(?:已出|不出了|不出|出|已收|不收了|不收|收)\s*[】\]]\s*/, '').trim();
    return `【${status}】${base ? ` ${base}` : ''}`;
  }

  function waitForElement(getter, timeout = 2200) {
    return new Promise((resolve) => {
      const startedAt = Date.now();
      const timer = setInterval(() => {
        const element = getter();
        if (element || Date.now() - startedAt >= timeout) {
          clearInterval(timer);
          resolve(element || null);
        }
      }, 40);
    });
  }

  async function updateTradePostTitle(button, status) {
    if (button.disabled) return;
    const context = tradePostContext();
    if (!context) return;
    const nextTitle = tradeTitleWithStatus(context.title, status);
    if (nextTitle === context.title) return;
    button.disabled = true;
    try {
      // 走编辑接口改标题，不打开编辑器；正文原样回传，避免被清空
      const postId = currentPostId();
      const content = luckyPostMarkdownFromConfig(postId)
        || context.firstFloor.querySelector('.post-content')?.textContent
        || '';
      if (!content) throw new Error('没有取到正文内容');
      await luckyEditPostViaApi({ postId, title: nextTitle, content });
      luckyRefreshPostView();
    } catch (error) {
      console.warn('[NSIT] 更新交易状态失败', error);
      button.disabled = false;
    }
  }

  function renderTradeStatusActions() {
    const context = tradePostContext();
    const existing = document.querySelector('[data-nsit-trade-status-actions]');
    if (!featureEnabled('tradeStatus')) {
      existing?.remove();
      return;
    }
    if (!context || document.querySelector('#mde-title') || (context.type === 'sell' ? /已出|不出/.test(context.title) : /已收|不收/.test(context.title))) {
      existing?.remove();
      return;
    }
    const floorLink = context.firstFloor.querySelector('.floor-link[href="#0"]');
    if (!floorLink) return;
    if (existing?.nextElementSibling === floorLink) return;
    existing?.remove();
    const actions = document.createElement('span');
    actions.dataset.nsitTradeStatusActions = '';
    actions.className = 'nsit-trade-status-actions';
    const specs = context.type === 'sell' ? [['已出', '已出'], ['不出了', '不出了']] : [['已收', '已收'], ['不收了', '不收了']];
    specs.forEach(([label, status]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'nsit-trade-status-button';
      button.dataset.nsitTradeStatus = status;
      button.textContent = label;
      button.title = `标记为${label}`;
      actions.append(button);
    });
    floorLink.before(actions);
  }

  function installTradeStatusActions() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    if (pageWindow[TRADE_STATUS_RUNTIME_KEY]) return;
    pageWindow[TRADE_STATUS_RUNTIME_KEY] = true;
    GM_addStyle('.nsit-trade-status-actions{display:inline-flex;align-items:center;gap:5px;margin-right:8px;vertical-align:middle}.nsit-trade-status-button{margin:0;padding:4px 7px;border:1px solid var(--nsit-line-strong);border-radius:5px;background:var(--nsit-surface);color:var(--nsit-ink-soft-2);font:inherit;font-size:12px;line-height:1;cursor:pointer}.nsit-trade-status-button:hover{border-color:var(--nsit-fieldline);background:var(--nsit-raised)}.nsit-trade-status-button[data-nsit-trade-status="已出"]{border-color:var(--nsit-accent);background:var(--nsit-accent);color:var(--nsit-on-accent)}.nsit-trade-status-button[data-nsit-trade-status="已出"]:hover{border-color:var(--nsit-accent-hover-2);background:var(--nsit-accent-hover-2)}.nsit-trade-status-button[data-nsit-trade-status="已收"]{border-color:var(--nsit-info);background:var(--nsit-info);color:var(--nsit-on-accent)}.nsit-trade-status-button[data-nsit-trade-status="已收"]:hover{border-color:var(--nsit-info-ink);background:var(--nsit-info-ink)}.nsit-trade-status-button:disabled{cursor:wait;opacity:.55}');
    document.addEventListener('click', (event) => {
      const button = event.target.closest('[data-nsit-trade-status]');
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      updateTradePostTitle(button, button.dataset.nsitTradeStatus);
    });
  }

  function repliedPostsStorageKey() {
    const uid = currentNodeSeekUserId();
    return uid ? `${REPLIED_POSTS_STORAGE_KEY}-${uid}` : '';
  }

  function repliedFloors(postId) {
    const storageKey = repliedPostsStorageKey();
    if (!storageKey) return [];
    try {
      const posts = JSON.parse(localStorage.getItem(storageKey) || '{}');
      const floors = posts?.[postId];
      return Array.isArray(floors) ? floors.filter((floor) => Number.isInteger(floor) && floor > 0).sort((left, right) => left - right) : [];
    } catch (_) {
      return [];
    }
  }

  function postIdFromUrl(url) {
    return String(url || '').match(/\/post-(\d+)(?:-|$)/)?.[1] || '';
  }

  function postFilterRules() {
    try {
      const saved = JSON.parse(localStorage.getItem(POST_FILTER_RULES_STORAGE_KEY) || '[]');
      if (!Array.isArray(saved)) return [];
      return saved.map((rule) => ({
        id: String(rule?.id || ''),
        keywords: String(rule?.keywords || '').trim(),
        keywordMode: rule?.keywordMode === 'all' ? 'all' : 'any',
        author: String(rule?.author || '').trim(),
        action: ['hide', 'fold', 'highlight'].includes(rule?.action) ? rule.action : 'fold',
        color: /^#[0-9a-f]{6}$/i.test(rule?.color || '') ? rule.color : '#fff9c4',
        enabled: rule?.enabled !== false,
        createdAt: Number(rule?.createdAt) || 0,
      })).filter((rule) => rule.id && (rule.keywords || rule.author));
    } catch (_) {
      return [];
    }
  }

  function savePostFilterRules(rules) {
    localStorage.setItem(POST_FILTER_RULES_STORAGE_KEY, JSON.stringify(rules));
  }

  function postFilterKeywords(rule) {
    return rule.keywords.split(/[，,]/).map((word) => word.trim().toLocaleLowerCase()).filter(Boolean);
  }

  function postFilterUsers(rule) {
    return rule.author.split(/[，,]/).map((name) => name.trim().toLocaleLowerCase()).filter(Boolean);
  }

  function postFilterAuthor(item) {
    const selectors = [
      '[data-user-nickname]', '[data-username]', '.info-author', '.post-author', '.post-list-author',
      '.post-list-meta a[href^="/space/"]', '.post-list-info a[href^="/space/"]',
      'a[href^="/space/"]', 'a[href^="/u/"]',
    ];
    for (const selector of selectors) {
      const element = item.querySelector(selector);
      const name = element?.dataset.userNickname || element?.dataset.username || element?.textContent?.trim();
      if (name) return name.toLocaleLowerCase();
    }
    return '';
  }

  function postFilterRuleMatches(rule, title, author) {
    if (!rule.enabled) return false;
    const words = postFilterKeywords(rule);
    const keywordMatches = !words.length || (rule.keywordMode === 'all'
      ? words.every((word) => title.includes(word))
      : words.some((word) => title.includes(word)));
    const users = postFilterUsers(rule);
    return keywordMatches && (!users.length || users.includes(author));
  }

  function resetPostFilterItem(item) {
    item.classList.remove('nsit-filter-hidden', 'nsit-filter-folded', 'nsit-filter-highlighted');
    item.style.removeProperty('--nsit-filter-highlight');
    item.querySelectorAll('[data-nsit-filter-fold-notice]').forEach((notice) => notice.remove());
    delete item.dataset.nsitFilterProcessed;
    delete item.dataset.nsitFilterUnfolded;
  }

  function addPostFilterFoldNotice(item, rules) {
    if (item.querySelector('[data-nsit-filter-fold-notice]')) return;
    const notice = document.createElement('div');
    notice.className = 'nsit-filter-fold-notice';
    notice.dataset.nsitFilterFoldNotice = '';
    const labels = rules.map((rule) => rule.keywords || `用户：${rule.author}`).join('、');
    notice.innerHTML = `<span>已折叠匹配过滤条件「${escapeHtml(labels)}」的主题</span><button type="button">查看</button>`;
    notice.querySelector('button').addEventListener('click', () => {
      item.classList.remove('nsit-filter-folded');
      item.dataset.nsitFilterUnfolded = 'true';
      notice.remove();
    });
    item.prepend(notice);
  }

  function filterPostListItems({ reapply = false } = {}) {
    const rules = postFilterRules();
    document.querySelectorAll('.post-list-item').forEach((item) => {
      if (reapply) resetPostFilterItem(item);
      if (item.dataset.nsitFilterProcessed || item.dataset.nsitFilterUnfolded) return;
      const title = item.querySelector('.post-title > a')?.textContent?.trim().toLocaleLowerCase() || '';
      if (!title) return;
      const matches = rules.filter((rule) => postFilterRuleMatches(rule, title, postFilterAuthor(item)));
      if (!matches.length) return;
      const hidden = matches.some((rule) => rule.action === 'hide');
      const folded = matches.filter((rule) => rule.action === 'fold');
      const colors = [...new Set(matches.filter((rule) => rule.action === 'highlight').map((rule) => rule.color))];
      if (hidden) item.classList.add('nsit-filter-hidden');
      else if (folded.length) {
        item.classList.add('nsit-filter-folded');
        addPostFilterFoldNotice(item, folded);
      } else if (colors.length) {
        item.classList.add('nsit-filter-highlighted');
        item.style.setProperty('--nsit-filter-highlight', colors.length === 1 ? colors[0] : `linear-gradient(90deg, ${colors.join(', ')})`);
      }
      item.dataset.nsitFilterProcessed = 'true';
    });
  }

  function postFilterRuleSummary(rule) {
    const relation = rule.keywords ? (rule.keywordMode === 'all' ? '全部命中' : '任一命中') : '不限制关键词';
    const author = rule.author ? ` · 用户昵称（任一完全匹配）：${rule.author}` : '';
    const action = { hide: '彻底隐藏', fold: '折叠展示', highlight: '高亮' }[rule.action];
    return `${relation}${author} · ${action}`;
  }

  function postFilterRuleTitle(rule) {
    if (rule.author && rule.keywords) return `@${rule.author} · ${rule.keywords}`;
    if (rule.author) return `@${rule.author}`;
    return rule.keywords;
  }

  function postFilterRuleDetail(rule) {
    const relation = rule.keywords ? (rule.keywordMode === 'all' ? '关键词全部命中' : '关键词任一命中') : '用户昵称任一完全匹配';
    const action = { hide: '彻底隐藏', fold: '折叠展示', highlight: '高亮' }[rule.action];
    return `${relation} · ${action}`;
  }

  function filterPostFilterRuleList(panel) {
    const query = panel._nsitPostFilterState?.query || '';
    const list = panel.querySelector('.nsit-filter-rule-list');
    if (!list) return;
    const rules = Array.from(list.querySelectorAll('[data-nsit-filter-search-text]'));
    let matches = 0;
    rules.forEach((item) => {
      const matched = !query || item.dataset.nsitFilterSearchText.includes(query);
      item.hidden = !matched;
      if (matched) matches += 1;
    });
    let empty = list.querySelector('[data-nsit-filter-search-empty]');
    if (!matches && rules.length) {
      if (!empty) {
        empty = document.createElement('li');
        empty.className = 'nsit-filter-empty';
        empty.dataset.nsitFilterSearchEmpty = '';
        empty.textContent = '没有符合搜索条件的规则。';
        list.append(empty);
      }
    } else {
      empty?.remove();
    }
  }

  function renderPostFilterPanel() {
    const panel = document.querySelector('[data-nsit-post-filter-panel]');
    if (!panel) return;
    const state = panel._nsitPostFilterState || { tab: 'block', query: '', editingId: '' };
    const rules = postFilterRules();
    const visible = rules.filter((rule) => state.tab === 'highlight' ? rule.action === 'highlight' : rule.action !== 'highlight');
    const editing = rules.find((rule) => rule.id === state.editingId);
    const ruleForm = editing || { keywords: '', keywordMode: 'any', author: '', action: state.tab === 'highlight' ? 'highlight' : 'fold', color: '#fff9c4', enabled: true };
    const form = state.editingId === 'new' || editing ? `<form data-nsit-post-filter-form class="nsit-filter-rule-form">
      <div class="nsit-filter-keywords"><label>关键词<input name="keywords" value="${escapeHtml(ruleForm.keywords)}" placeholder="可选；用逗号分隔多个关键词"></label><span class="nsit-filter-keyword-mode"><span>关键词关系</span><span role="group" aria-label="关键词关系"><label><input type="radio" name="keywordMode" value="any"${ruleForm.keywordMode !== 'all' ? ' checked' : ''}>任一</label><label><input type="radio" name="keywordMode" value="all"${ruleForm.keywordMode === 'all' ? ' checked' : ''}>全部</label></span></span></div>
      <label>用户昵称<input name="author" value="${escapeHtml(ruleForm.author)}" placeholder="可选；逗号分隔，任一昵称完全匹配"></label>
      <label>处理方式<select name="action"><option value="fold"${ruleForm.action === 'fold' ? ' selected' : ''}>折叠展示</option><option value="hide"${ruleForm.action === 'hide' ? ' selected' : ''}>彻底隐藏</option><option value="highlight"${ruleForm.action === 'highlight' ? ' selected' : ''}>高亮</option></select></label>
      <label class="nsit-filter-color-field${ruleForm.action === 'highlight' ? '' : ' is-hidden'}">高亮颜色<input name="color" type="color" value="${escapeHtml(ruleForm.color)}"></label>
      <div class="nsit-filter-form-actions"><button type="button" data-nsit-filter-action="cancel-edit">取消</button><button type="submit">${editing ? '保存条件' : '添加条件'}</button></div>
    </form>` : '';
    const list = visible.length ? visible.map((rule) => `<li class="${rule.enabled ? '' : 'is-disabled'}" data-nsit-filter-search-text="${escapeHtml(`${rule.keywords} ${rule.author} ${postFilterRuleSummary(rule)}`.toLocaleLowerCase())}"><span class="nsit-filter-rule-color" style="background:${escapeHtml(rule.action === 'highlight' ? rule.color : rule.action === 'hide' ? '#d85b5b' : '#d89b32')}"></span><div class="nsit-filter-rule-copy"><strong>${escapeHtml(postFilterRuleTitle(rule))}</strong><small>${escapeHtml(postFilterRuleDetail(rule))}</small></div><span class="nsit-filter-rule-tools"><label class="nsit-filter-switch" title="${rule.enabled ? '禁用条件' : '启用条件'}"><input type="checkbox" data-nsit-filter-toggle="${escapeHtml(rule.id)}"${rule.enabled ? ' checked' : ''}><i></i></label><span class="nsit-filter-rule-actions"><button type="button" data-nsit-filter-action="edit" data-rule-id="${escapeHtml(rule.id)}">编辑</button><button type="button" data-nsit-filter-action="delete" data-rule-id="${escapeHtml(rule.id)}">删除</button></span></span></li>`).join('') : '<li class="nsit-filter-empty">还没有符合条件的规则。</li>';
    panel.innerHTML = `<div class="nsit-filter-panel-head"><strong>内容与用户过滤</strong><button type="button" data-nsit-filter-action="close" aria-label="关闭">×</button></div><div class="nsit-filter-toolbar"><input type="search" data-nsit-filter-search value="${escapeHtml(state.query)}" placeholder="搜索过滤条件"><button type="button" data-nsit-filter-action="new">＋ 新增</button></div><div class="nsit-filter-tabs"><button type="button" data-nsit-filter-tab="block" class="${state.tab === 'block' ? 'is-active' : ''}">🚫 屏蔽</button><button type="button" data-nsit-filter-tab="highlight" class="${state.tab === 'highlight' ? 'is-active' : ''}">🎨 高亮</button><button type="button" class="nsit-filter-clear" data-nsit-filter-action="clear">清空当前组</button></div>${form}<ul class="nsit-filter-rule-list">${list}</ul>`;
    panel._nsitPostFilterState = state;
    filterPostFilterRuleList(panel);
  }

  function ensurePostFilterPanel() {
    let panel = document.querySelector('[data-nsit-post-filter-panel]');
    if (panel) return panel;
    panel = document.createElement('section');
    panel.className = 'nsit-post-filter-panel';
    panel.dataset.nsitPostFilterPanel = '';
    document.body.append(panel);
    panel.addEventListener('input', (event) => {
      if (event.target.matches('[name="keywords"], [name="author"]')) event.target.form?.querySelector('[name="keywords"]')?.setCustomValidity('');
      if (event.target.matches('[data-nsit-filter-search]')) {
        panel._nsitPostFilterState.query = event.target.value.toLocaleLowerCase();
        filterPostFilterRuleList(panel);
      }
    });
    panel.addEventListener('change', (event) => {
      const id = event.target.dataset.nsitFilterToggle;
      if (id) {
        savePostFilterRules(postFilterRules().map((rule) => rule.id === id ? { ...rule, enabled: event.target.checked } : rule));
        filterPostListItems({ reapply: true }); renderPostFilterPanel();
        return;
      }
      if (!event.target.matches('[name="action"]')) return;
      const color = event.target.form?.querySelector('.nsit-filter-color-field');
      if (color) color.classList.toggle('is-hidden', event.target.value !== 'highlight');
    });
    panel.addEventListener('submit', (event) => {
      if (!event.target.matches('[data-nsit-post-filter-form]')) return;
      event.preventDefault();
      const values = new FormData(event.target);
      const state = panel._nsitPostFilterState;
      const existing = postFilterRules().find((rule) => rule.id === state.editingId);
      const next = { id: state.editingId === 'new' ? `${Date.now()}-${Math.random().toString(36).slice(2)}` : state.editingId, keywords: String(values.get('keywords') || '').trim(), keywordMode: values.get('keywordMode') === 'all' ? 'all' : 'any', author: String(values.get('author') || '').trim(), action: values.get('action'), color: String(values.get('color') || '#fff9c4'), enabled: existing?.enabled !== false, createdAt: Date.now() };
      if (!postFilterKeywords(next).length && !next.author) {
        event.target.querySelector('[name="keywords"]')?.setCustomValidity('请至少填写关键词或用户昵称');
        event.target.querySelector('[name="keywords"]')?.reportValidity();
        return;
      }
      const rules = postFilterRules();
      const index = rules.findIndex((rule) => rule.id === next.id);
      if (index >= 0) rules[index] = { ...rules[index], ...next }; else rules.unshift(next);
      savePostFilterRules(rules); state.editingId = ''; filterPostListItems({ reapply: true }); renderPostFilterPanel();
    });
    panel.addEventListener('click', (event) => {
      const action = event.target.closest('[data-nsit-filter-action]')?.dataset.nsitFilterAction;
      const id = event.target.closest('[data-rule-id]')?.dataset.ruleId;
      const state = panel._nsitPostFilterState;
      if (event.target.matches('[data-nsit-filter-tab]')) { state.tab = event.target.dataset.nsitFilterTab; state.editingId = ''; renderPostFilterPanel(); return; }
      if (action === 'close') { panel.classList.remove('is-open'); return; }
      if (action === 'new') { state.editingId = 'new'; renderPostFilterPanel(); return; }
      if (action === 'cancel-edit') { state.editingId = ''; renderPostFilterPanel(); return; }
      if (action === 'edit') { state.editingId = id; renderPostFilterPanel(); return; }
      if (action === 'delete') { savePostFilterRules(postFilterRules().filter((rule) => rule.id !== id)); filterPostListItems({ reapply: true }); renderPostFilterPanel(); return; }
      if (action === 'clear') {
        const group = state.tab === 'highlight' ? '高亮' : '屏蔽';
        if (!window.confirm(`确定清空“${group}”组的全部过滤条件吗？此操作无法撤销。`)) return;
        savePostFilterRules(postFilterRules().filter((rule) => state.tab === 'highlight' ? rule.action !== 'highlight' : rule.action === 'highlight'));
        filterPostListItems({ reapply: true }); renderPostFilterPanel();
      }
    });
    return panel;
  }

  function openPostFilterPanel() {
    const panel = ensurePostFilterPanel();
    panel.classList.add('is-open');
    renderPostFilterPanel();
  }

  function ensurePostFilterTrigger() {
    if (!featureEnabled('postFilter')) {
      document.querySelector('[data-nsit-post-filter-trigger]')?.remove();
      document.querySelector('[data-nsit-post-filter-panel]')?.remove();
      return;
    }
    const head = document.querySelector('#nsk-head');
    if (!head || head.querySelector('[data-nsit-post-filter-trigger]')) return;
    let group = head.querySelector('[data-nsit-post-filter-icon-group]');
    if (!group) {
      group = document.createElement('div');
      group.className = 'right-button-group';
      group.dataset.nsitPostFilterIconGroup = '';
      const anchor = head.querySelector('.color-theme-switcher, .search-box');
      if (anchor?.parentElement === head) head.insertBefore(group, anchor);
      else head.append(group);
    }
    const trigger = document.createElement('button');
    trigger.type = 'button'; trigger.className = 'nsit-post-filter-trigger'; trigger.dataset.nsitPostFilterTrigger = '';
    trigger.title = '关键字过滤管理'; trigger.setAttribute('aria-label', trigger.title);
    trigger.innerHTML = '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M6 9L20.4 25.8178V38.4444L27.6 42V25.8178L42 9H6Z" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/></svg>';
    trigger.addEventListener('click', openPostFilterPanel);
    group.append(trigger);
  }

  function installPostFilters() {
    if (window[POST_FILTER_RUNTIME_KEY]) return;
    window[POST_FILTER_RUNTIME_KEY] = true;
    GM_addStyle('#nsk-head [data-nsit-post-filter-icon-group]{display:flex;align-items:center;gap:0;border-left:1px solid var(--border-color,var(--nsit-line-2));margin-left:6px;padding-left:6px;height:30px}.nsit-post-filter-trigger{display:inline-grid;place-items:center;width:30px;height:30px;margin:0;padding:0 6px;border:0;border-radius:6px;background:transparent;color:inherit;cursor:pointer}.nsit-post-filter-trigger:hover{background:var(--nsit-hover)}.nsit-post-filter-trigger svg{width:17px;height:17px}.post-list-item.nsit-filter-hidden{display:none!important}.post-list-item.nsit-filter-highlighted{background:var(--nsit-filter-highlight)!important}body.dark-layout .post-list-item.nsit-filter-highlighted{background:linear-gradient(var(--nsit-hl-veil),var(--nsit-hl-veil)),var(--nsit-filter-highlight)!important}.post-list-item.nsit-filter-folded>:not(.nsit-filter-fold-notice){display:none!important}.nsit-filter-fold-notice{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;color:var(--nsit-fold-warn);font-size:13px}.nsit-filter-fold-notice button{border:0;background:transparent;color:inherit;text-decoration:underline;cursor:pointer}.nsit-post-filter-panel{position:fixed;z-index:2147483647;top:62px;right:18px;display:none;width:min(440px,calc(100vw - 32px));max-height:calc(100vh - 80px);overflow:auto;border:1px solid var(--nsit-line-strong);border-radius:10px;background:var(--nsit-surface);color:var(--nsit-ink);font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-shadow:0 16px 42px var(--nsit-shadow)}.nsit-post-filter-panel.is-open{display:block}.nsit-filter-panel-head,.nsit-filter-toolbar,.nsit-filter-tabs,.nsit-filter-form-actions{display:flex;align-items:center;gap:8px}.nsit-filter-panel-head{box-sizing:border-box;height:48px;margin:0;padding:8px 14px;border:0;border-bottom:1px solid var(--nsit-line);background:var(--nsit-surface)}.nsit-filter-panel-head strong{font-size:16px;line-height:1.2}.nsit-filter-panel-head button{display:grid;place-items:center;flex:none;width:28px;height:28px;margin:0 0 0 auto;padding:0!important;border:0!important;border-radius:50%!important;background:transparent!important;color:var(--nsit-dim)!important;font:22px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif!important;cursor:pointer}.nsit-filter-panel-head button:hover{background:var(--nsit-hover-bg)!important;color:var(--nsit-ink)!important}.nsit-filter-toolbar{padding:12px 14px 8px}.nsit-filter-toolbar input{min-width:0;flex:1}.nsit-post-filter-panel input,.nsit-post-filter-panel select{box-sizing:border-box;width:100%;border:1px solid var(--nsit-line-strong);border-radius:6px;padding:7px 8px;background:var(--nsit-surface);color:inherit;font:inherit}.nsit-post-filter-panel button{border:1px solid var(--nsit-line-strong);border-radius:6px;background:var(--nsit-surface);color:var(--nsit-ink-soft-2);padding:6px 9px;font:inherit;cursor:pointer}.nsit-filter-tabs{padding:0 14px 10px;border-bottom:1px solid var(--nsit-line)}.nsit-filter-clear{margin-left:auto!important;border-color:var(--nsit-danger-line-2)!important;background:var(--nsit-danger-soft-2)!important;color:var(--nsit-danger-deep)!important}.nsit-filter-tabs .is-active{border-color:var(--nsit-accent);background:var(--nsit-accent-soft);color:var(--nsit-accent-ink)}.nsit-filter-rule-form{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:0;padding:14px;border:0;border-bottom:1px solid var(--nsit-line);background:var(--nsit-sunken)}.nsit-filter-rule-form label{display:grid;gap:4px;color:var(--nsit-ink-soft);font-size:12px}.nsit-filter-keywords{display:grid;grid-column:1/-1;grid-template-columns:minmax(0,1fr) auto;gap:9px}.nsit-filter-keywords>label,.nsit-filter-keyword-mode{display:grid;gap:4px;color:var(--nsit-ink-soft);font-size:12px}.nsit-filter-keyword-mode>span:first-child{line-height:1.45}.nsit-filter-keyword-mode>[role="group"]{display:flex;align-items:center;gap:8px;min-height:34px}.nsit-filter-keyword-mode label{display:flex;align-items:center;gap:3px;color:var(--nsit-ink-soft);cursor:pointer}.nsit-filter-keyword-mode input{width:15px;height:15px;margin:0;padding:0;accent-color:var(--nsit-info)}.nsit-filter-rule-form .nsit-filter-form-actions{grid-column:1/-1}.nsit-filter-rule-form input[type="color"]{height:34px;padding:3px}.nsit-filter-color-field.is-hidden{display:none}.nsit-filter-form-actions{justify-content:flex-end;margin:5px -14px -14px;padding:12px 14px;border-top:1px solid var(--nsit-line);background:var(--nsit-surface)}.nsit-filter-form-actions button:last-child{border-color:var(--nsit-info);background:var(--nsit-info);color:var(--nsit-on-info)}.nsit-filter-rule-list{display:grid;gap:0;margin:0;padding:0;list-style:none}.nsit-filter-rule-list li{display:grid;grid-template-columns:9px minmax(0,1fr) auto;align-items:center;column-gap:14px;margin:0;padding:8px 14px;border-bottom:1px solid var(--nsit-line-soft-2)}.nsit-filter-rule-list li[hidden]{display:none}.nsit-filter-rule-list li.is-disabled{opacity:.5}.nsit-filter-rule-copy{display:grid;gap:1px;min-width:0}.nsit-filter-rule-list strong,.nsit-filter-rule-list small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nsit-filter-rule-list strong{line-height:20px}.nsit-filter-rule-list small{color:var(--nsit-muted);font-size:12px;line-height:17px}.nsit-filter-rule-color{width:9px;height:30px;border-radius:99px}.nsit-filter-rule-tools{display:flex;align-items:center;gap:9px;height:28px;white-space:nowrap}.nsit-filter-switch{position:relative;display:block;flex:none;width:30px;height:18px;cursor:pointer}.nsit-filter-switch input{position:absolute;opacity:0}.nsit-filter-switch i{display:block;width:30px;height:18px;border-radius:99px;background:var(--nsit-knob-off)}.nsit-filter-switch i::after{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--nsit-switch-knob);content:"";transition:transform .15s}.nsit-filter-switch input:checked+i{background:var(--nsit-switch-on)}.nsit-filter-switch input:checked+i::after{transform:translateX(12px)}.nsit-filter-rule-actions{display:flex;align-items:center;gap:2px;height:28px;white-space:nowrap}.nsit-filter-rule-actions button{display:inline-flex;align-items:center;height:28px;margin:0;padding:0 4px;border:0;background:transparent;color:var(--nsit-info);font-size:12px;line-height:1}.nsit-filter-rule-actions button:hover{background:transparent;color:var(--nsit-info-ink-2);text-decoration:underline}.nsit-filter-rule-actions button[data-nsit-filter-action="delete"]{color:var(--nsit-danger-ink-2)}.nsit-filter-rule-actions button[data-nsit-filter-action="delete"]:hover{color:var(--nsit-danger-ink-3)}.nsit-filter-empty{margin:0;padding:22px 14px;color:var(--nsit-muted);text-align:center}');
    ensurePostFilterTrigger();
    filterPostListItems();
  }

  function renderRepliedPostLabels() {
    if (!featureEnabled('repliedPosts')) {
      document.querySelectorAll('[data-nsit-replied-post-label]').forEach((label) => label.remove());
      return;
    }
    let posts = {};
    const storageKey = repliedPostsStorageKey();
    if (!storageKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) posts = saved;
    } catch (_) { /* 无法读取本地记录时不展示标签 */ }

    document.querySelectorAll('.post-list-item').forEach((item) => {
      const postId = postIdFromUrl(item.querySelector('.post-title a[href*="/post-"]')?.getAttribute('href'));
      const content = item.querySelector('.post-list-content');
      const existing = item.querySelector('[data-nsit-replied-post-label]');
      if (!postId || !content || !Array.isArray(posts[postId]) || !posts[postId].length) {
        existing?.remove();
        return;
      }
      if (existing) return;
      const label = document.createElement('span');
      label.className = 'nsit-replied-post-label-badge';
      label.dataset.nsitRepliedPostLabel = '';
      label.textContent = '已回复';
      content.append(label);
    });
  }

  function scrollToRepliedFloor(floorId) {
    const escapedFloor = CSS.escape(String(floorId));
    const directTarget = document.querySelector(`#comment-${escapedFloor}, #floor-${escapedFloor}, [data-floor-id="${escapedFloor}"], [data-floor="${escapedFloor}"], [data-comment-floor="${escapedFloor}"]`);
    const floorLink = Array.from(document.querySelectorAll('a[href]')).find((link) => {
      const href = link.getAttribute('href') || '';
      return href === `#${floorId}` || href === `#comment-${floorId}` || href.includes(`floor_id=${floorId}`);
    });
    const target = directTarget || floorLink?.closest('.comment, [class*="comment"]') || floorLink;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const postId = currentPostId();
    if (!postId) return;
    const page = Math.floor((floorId - 1) / 10) + 1;
    location.assign(`/post-${postId}-${page}#${floorId}`);
  }

  function renderRepliedPostMenu() {
    const postId = currentPostId();
    const menu = document.querySelector('.comment-menu');
    const current = document.querySelector('[data-nsit-replied-post-menu]');
    const floors = postId && featureEnabled('repliedPosts') ? repliedFloors(postId) : [];
    if (!menu || !floors.length) {
      current?.remove();
      return;
    }

    const visible = floors.slice(0, 10);
    const extra = floors.slice(10);
    const signature = floors.join(',');
    const post = menu.closest('.nsk-post');
    const title = post?.querySelector('.post-title');
    const topPager = document.querySelector('.post-top-pager');
    const pagerNavigation = topPager?.querySelector('[role="navigation"]');
    const pagerRow = topPager?.parentElement;
    const showWithPager = currentPostPage() > 1 && Boolean(pagerNavigation && pagerRow);
    if (current?.dataset.nsitRepliedFloors === signature) {
      if (showWithPager) {
        if (current.parentElement !== pagerRow || current.nextElementSibling !== topPager) {
          current.classList.add('nsit-replied-post-menu--pager');
          topPager.before(current);
        }
      } else if (title && current.previousElementSibling !== title) {
        current.classList.remove('nsit-replied-post-menu--pager');
        title.after(current);
      }
      return;
    }
    current?.remove();

    const tracker = document.createElement('span');
    tracker.className = 'nsit-replied-post-menu';
    tracker.dataset.nsitRepliedPostMenu = '';
    tracker.dataset.nsitRepliedFloors = signature;
    tracker.innerHTML = `<span class="nsit-replied-post-label">我的回复</span>${visible.map((floor) => `<button type="button" data-nsit-replied-floor="${floor}">#${floor}</button>`).join('')}${extra.length ? `<span class="nsit-replied-more-wrap"><button type="button" data-nsit-replied-more aria-expanded="false">更多 (${extra.length})</button><span class="nsit-replied-more-panel" hidden>${extra.map((floor) => `<button type="button" data-nsit-replied-floor="${floor}">#${floor}</button>`).join('')}</span></span>` : ''}`;
    if (showWithPager) {
      tracker.classList.add('nsit-replied-post-menu--pager');
      topPager.before(tracker);
    }
    else if (title) title.after(tracker);
    else (menu.closest('.content-item') || menu.parentElement)?.before(tracker);
  }

  async function syncRepliedComments() {
    const uid = currentNodeSeekUserId();
    if (!uid || !currentPostId()) return;
    const before = repliedFloors(currentPostId());
    const hasLocalData = before.length > 0;
    for (let page = 1; page <= 3; page += 1) {
      try {
        const response = await fetch(`/api/content/list-comments?uid=${encodeURIComponent(uid)}&page=${page}`);
        const payload = await response.json();
        if (!response.ok || !payload?.success || !Array.isArray(payload.comments)) return;
        const encounteredKnownComment = hasLocalData && payload.comments.some((comment) => before.includes(Number(comment?.floor_id)) && String(comment?.post_id) === currentPostId());
        mergeRepliedComments(payload);
        if (encounteredKnownComment || !payload.comments.length) return;
      } catch (_) {
        return;
      }
    }
  }

  function isOwnCommentListRequest(url) {
    try {
      const requestUrl = new URL(url, location.href);
      return requestUrl.origin === location.origin
        && requestUrl.pathname === '/api/content/list-comments'
        && requestUrl.searchParams.get('uid') === currentNodeSeekUserId();
    } catch (_) {
      return false;
    }
  }

  function installCommentListResponseListener() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    if (pageWindow[COMMENT_LISTENER_KEY]) return;

    GM_addStyle('.nsit-replied-post-menu{position:relative;display:flex;box-sizing:border-box;align-items:center;flex-wrap:wrap;gap:5px;width:100%;max-width:100%;margin:0 0 10px;padding:8px 10px;border:1px solid var(--nsit-accent-line);border-radius:7px;background:var(--nsit-accent-soft-2);color:var(--nsit-accent-ink-5);font-size:12px;line-height:1.4}.nsit-replied-post-menu--pager{display:inline-flex;width:fit-content;max-width:100%;margin:0 auto 0 0;padding:7px 10px}.nsit-replied-post-label{margin-right:2px;font-weight:600;white-space:nowrap}.nsit-replied-post-menu button{margin:0;padding:0;border:0;background:transparent;color:var(--nsit-info);font:inherit;font-size:12px;cursor:pointer}.nsit-replied-post-menu button:hover{text-decoration:underline}.nsit-replied-more-wrap{position:relative;display:inline-flex}.nsit-replied-more-panel{position:absolute;z-index:1000;top:calc(100% + 6px);right:0;display:flex;flex-wrap:wrap;gap:6px;width:max-content;max-width:240px;padding:8px;border:1px solid var(--nsit-line-strong);border-radius:7px;background:var(--nsit-surface);box-shadow:0 8px 18px var(--nsit-shadow-soft)}.post-list-item:has(.nsit-replied-post-label-badge){position:relative;background:var(--nsit-ok-soft-2)}.nsit-replied-post-label-badge{position:absolute;z-index:1;right:56px;bottom:7px;display:inline-block;margin:0;padding:2px 6px;border:1px solid var(--nsit-ok-line);border-radius:4px;background:var(--nsit-ok-soft);color:var(--nsit-ok);font-size:12px;line-height:16px;pointer-events:none}');
    document.addEventListener('click', (event) => {
      const floorButton = event.target.closest('[data-nsit-replied-floor]');
      if (floorButton) {
        event.preventDefault();
        scrollToRepliedFloor(Number(floorButton.dataset.nsitRepliedFloor));
        floorButton.closest('[data-nsit-replied-post-menu]')?.querySelector('[data-nsit-replied-more-panel]')?.setAttribute('hidden', '');
        floorButton.closest('[data-nsit-replied-post-menu]')?.querySelector('[data-nsit-replied-more]')?.setAttribute('aria-expanded', 'false');
        return;
      }
      const moreButton = event.target.closest('[data-nsit-replied-more]');
      if (moreButton) {
        const panel = moreButton.parentElement?.querySelector('[data-nsit-replied-more-panel]');
        if (!panel) return;
        panel.hidden = !panel.hidden;
        moreButton.setAttribute('aria-expanded', String(!panel.hidden));
        return;
      }
      document.querySelectorAll('[data-nsit-replied-more-panel]:not([hidden])').forEach((panel) => { panel.hidden = true; });
      document.querySelectorAll('[data-nsit-replied-more][aria-expanded="true"]').forEach((button) => button.setAttribute('aria-expanded', 'false'));
    });

    const handleResponse = (response) => {
      if (!response?.ok) return;
      response.clone().json().then(mergeRepliedComments).catch(() => {});
    };
    const originalFetch = pageWindow.fetch;
    if (typeof originalFetch === 'function') {
      pageWindow.fetch = function (...args) {
        const response = originalFetch.apply(this, args);
        const request = args[0];
        const url = typeof request === 'string' || request instanceof URL ? request : request?.url;
        if (isOwnCommentListRequest(url)) Promise.resolve(response).then(handleResponse).catch(() => {});
        return response;
      };
    }

    const xhrPrototype = pageWindow.XMLHttpRequest?.prototype;
    if (xhrPrototype) {
      const originalOpen = xhrPrototype.open;
      const originalSend = xhrPrototype.send;
      xhrPrototype.open = function (method, url, ...args) {
        this.__nsitCommentListRequest = isOwnCommentListRequest(url);
        return originalOpen.call(this, method, url, ...args);
      };
      xhrPrototype.send = function (...args) {
        if (this.__nsitCommentListRequest) {
          this.addEventListener('load', () => {
            if (this.status < 200 || this.status >= 300) return;
            try {
              const payload = this.responseType === 'json' ? this.response : JSON.parse(this.responseText);
              mergeRepliedComments(payload);
            } catch (_) { /* 非 JSON 或不可读响应直接忽略 */ }
          }, { once: true });
        }
        return originalSend.apply(this, args);
      };
    }

    pageWindow[COMMENT_LISTENER_KEY] = true;
  }

  function renderCatalogResults(app, records) {
    const container = app.querySelector('[data-nsit-catalog-results]');
    if (!records.length) {
      container.innerHTML = '<p class="nsit-catalog-empty">没有找到匹配的共享配置。</p>';
      return;
    }
    container.innerHTML = records.map((record, index) => `<button type="button" class="nsit-catalog-result" data-catalog-result="${index}"><span><strong>${escapeHtml(record.vendor)} · ${escapeHtml(record.model)}</strong><br>${escapeHtml(record.cpu)} · ${escapeHtml(record.memory)} · ${escapeHtml(record.disk)} · ${escapeHtml(record.bandwidth)} · ${escapeHtml(record.traffic)}</span><small>首次收录：${escapeHtml(record.submittedByNickname)}</small></button>`).join('');
    app._nsitCatalogResults = records;
  }

  function syncInlineMachineCatalogState(app) {
    const values = formValues(app);
    const required = !(String(values.vendor || '').trim() && String(values.model || '').trim());
    app.classList.toggle('nsit-catalog-required', required);
    app.classList.toggle('nsit-machine-catalog-ready', !required);
    if (required) app.classList.add('nsit-inline-catalog-open');
    else app.classList.remove('nsit-inline-catalog-open');
    return required;
  }

  function renderInlineMachineCatalogResults(app, records) {
    const container = app.querySelector('[data-nsit-inline-catalog-results]');
    if (!container) return;
    if (!records.length) {
      container.innerHTML = '<p class="nsit-catalog-empty">没有找到匹配的机器配置。</p>';
      return;
    }
    container.innerHTML = records.map((record, index) => `<button type="button" class="nsit-inline-catalog-result" data-nsit-inline-catalog-result="${index}"><strong>${escapeHtml(record.vendor)} · ${escapeHtml(record.model)}</strong><span class="nsit-inline-catalog-spec"><span>${escapeHtml(record.cpu)} · ${escapeHtml(record.memory)} · ${escapeHtml(record.disk)}</span><small>@${escapeHtml(record.submittedByNickname)}</small></span><span>流量 ${escapeHtml(record.traffic)} · 带宽 ${escapeHtml(record.bandwidth)}</span></button>`).join('');
    app._nsitInlineCatalogResults = records;
  }

  async function loadInlineMachineCatalog(app) {
    const input = app.querySelector('[data-nsit-inline-catalog-search]');
    const container = app.querySelector('[data-nsit-inline-catalog-results]');
    if (!input || !container) return;
    const query = input.value.trim();
    app._nsitInlineCatalogSearchAbort?.abort();
    app._nsitInlineCatalogSearchSignature = query;
    if (!MACHINE_CATALOG_API_URL) {
      container.innerHTML = '<p class="nsit-catalog-empty">共享配置服务尚未配置。</p>';
      return;
    }
    if (query && keywordLength(query) < 2) {
      container.innerHTML = '<p class="nsit-catalog-empty">至少输入 2 个字符开始搜索。</p>';
      return;
    }
    container.innerHTML = '<p class="nsit-catalog-empty">正在加载机器配置…</p>';
    try {
      const controller = new AbortController();
      app._nsitInlineCatalogSearchAbort = controller;
      const response = await fetch(catalogApiUrl('v1/public/machine-configs', { q: query, limit: 30 }), { signal: controller.signal });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || `查询失败（HTTP ${response.status}）`);
      if (app._nsitInlineCatalogSearchSignature !== query) return;
      renderInlineMachineCatalogResults(app, data.records || []);
    } catch (error) {
      if (error?.name === 'AbortError' || app._nsitInlineCatalogSearchSignature !== query) return;
      container.innerHTML = `<p class="nsit-catalog-empty">${escapeHtml(error.message || '查询失败，请稍后重试。')}</p>`;
    }
  }

  function scheduleInlineMachineCatalogSearch(app, immediate = false) {
    clearTimeout(app._nsitInlineCatalogSearchTimer);
    if (immediate) {
      loadInlineMachineCatalog(app);
      return;
    }
    app._nsitInlineCatalogSearchTimer = setTimeout(() => loadInlineMachineCatalog(app), 220);
  }

  function openMachineCatalog(app) {
    const values = formValues(app);
    const form = app.querySelector('[data-nsit-catalog-search]');
    form.elements.catalogVendor.value = values.vendor || '';
    form.elements.catalogModel.value = values.model || '';
    app.classList.add('nsit-catalog-open');
    app.querySelector('.nsit-catalog-modal').setAttribute('aria-hidden', 'false');
    form.elements.catalogVendor.focus();
  }

  function closeMachineCatalog(app) {
    app.classList.remove('nsit-catalog-open');
    app.querySelector('.nsit-catalog-modal').setAttribute('aria-hidden', 'true');
  }

  function closeRegisteredMachineConfigs(app) {
    app.classList.remove('nsit-registered-machine-configs-open');
    app.querySelector('.nsit-registered-machine-configs-modal').setAttribute('aria-hidden', 'true');
  }

  function renderRegisteredMachineConfigs(app, records) {
    const container = app.querySelector('[data-nsit-registered-machine-configs]');
    if (!records.length) {
      container.innerHTML = '<p class="nsit-catalog-empty">你还没有注册过机器配置。</p>';
      return;
    }
    container.innerHTML = records.map((record) => `<article class="nsit-registered-machine-config"><strong>${escapeHtml(record.vendor)} · ${escapeHtml(record.model)}</strong><span>${escapeHtml(record.cpu)} · ${escapeHtml(record.memory)} · ${escapeHtml(record.disk)} · 流量 ${escapeHtml(record.traffic)} · 带宽 ${escapeHtml(record.bandwidth)}</span><small>${escapeHtml(currencyCode(record.currency) || record.currency)} ${escapeHtml(record.renewalAmount)} / ${escapeHtml(record.renewalCycle)} · 收录于 ${escapeHtml(String(record.createdAt || '').slice(0, 10))}</small></article>`).join('');
  }

  async function openRegisteredMachineConfigs(app) {
    const nickname = currentNodeSeekNickname();
    const container = app.querySelector('[data-nsit-registered-machine-configs]');
    app.classList.add('nsit-registered-machine-configs-open');
    app.querySelector('.nsit-registered-machine-configs-modal').setAttribute('aria-hidden', 'false');
    if (!nickname) {
      container.innerHTML = '<p class="nsit-catalog-empty">未能读取当前 NodeSeek 昵称，无法查询已注册配置。</p>';
      return;
    }
    container.innerHTML = '<p class="nsit-catalog-empty">正在查询 @' + escapeHtml(nickname) + ' 注册的配置…</p>';
    try {
      const response = await fetch(catalogApiUrl('v1/machine-configs/submitted', { nickname }));
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || `查询失败（HTTP ${response.status}）`);
      renderRegisteredMachineConfigs(app, data.records || []);
    } catch (error) {
      container.innerHTML = `<p class="nsit-catalog-empty">${escapeHtml(error.message || '查询失败，请稍后重试。')}</p>`;
    }
  }

  function closeModelSuggestions(app) {
    const suggest = app.querySelector('.nsit-model-suggest');
    if (suggest) suggest.classList.remove('is-open');
  }

  function renderModelSuggestions(app, records) {
    const suggest = app.querySelector('.nsit-model-suggest');
    const menu = app.querySelector('[data-nsit-model-suggest-menu]');
    if (!suggest || !menu) return;
    if (!records.length) {
      menu.innerHTML = '<p class="nsit-model-suggest-empty">未匹配到配置，直接输入即可，期待您贡献此配置</p>';
    } else {
      menu.innerHTML = records.map((record, index) => `<button type="button" class="nsit-model-suggestion" data-nsit-model-suggestion="${index}"><strong>${escapeHtml(record.model)}</strong><small>@${escapeHtml(record.submittedByNickname)}</small><span class="nsit-model-suggestion-vendor">${escapeHtml(record.vendor)}</span><span class="nsit-model-suggestion-spec">${escapeHtml(record.cpu)} · ${escapeHtml(record.memory)} · ${escapeHtml(record.disk)}</span><span class="nsit-model-suggestion-network">流量 ${escapeHtml(record.traffic)} · 带宽 ${escapeHtml(record.bandwidth)}</span><span class="nsit-model-suggestion-renewal">${escapeHtml(currencyCode(record.currency) || record.currency)} ${escapeHtml(record.renewalAmount)} / ${escapeHtml(record.renewalCycle)}</span></button>`).join('');
    }
    app._nsitModelSuggestions = records;
    suggest.classList.add('is-open');
  }

  function searchModelSuggestions(app) {
    const values = formValues(app);
    const vendor = String(values.vendor || '').trim();
    const model = String(values.model || '').trim();
    const signature = `${vendor}\u0000${model}`;
    clearTimeout(app._nsitModelSearchTimer);
    app._nsitModelSearchAbort?.abort();
    app._nsitModelSearchSignature = signature;
    if (!MACHINE_CATALOG_API_URL || !model) {
      closeModelSuggestions(app);
      return;
    }
    app._nsitModelSearchTimer = setTimeout(async () => {
      try {
        const cached = app._nsitModelSearchCache?.get(signature);
        if (cached?.expiresAt > Date.now()) {
          renderModelSuggestions(app, cached.records);
          return;
        }
        const controller = new AbortController();
        app._nsitModelSearchAbort = controller;
        const response = await fetch(catalogApiUrl('v1/machine-configs/search', { vendor, model }), { signal: controller.signal });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error || `搜索失败（HTTP ${response.status}）`);
        if (app._nsitModelSearchSignature !== signature) return;
        const records = data.records || [];
        const cache = app._nsitModelSearchCache ||= new Map();
        cache.set(signature, { records, expiresAt: Date.now() + 1500 });
        if (cache.size > 20) cache.delete(cache.keys().next().value);
        renderModelSuggestions(app, records);
      } catch (error) {
        if (error.name === 'AbortError') return;
        if (app._nsitModelSearchSignature !== signature) return;
        closeModelSuggestions(app);
      }
    }, 300);
  }

  function applyModelSuggestion(app, record) {
    MACHINE_CATALOG_FIELDS.forEach((name) => {
      const control = app.querySelector(`[name="${CSS.escape(name)}"]`);
      if (control) control.value = record[name] || '';
    });
    refreshVendorPicker(app.querySelector('.nsit-vendor-picker'));
    refreshTitle(app); refreshCard(app); refreshPricePreview(app); refreshRemainingTrafficValidity(app); saveDraft(app);
    saveActiveMachine(app); renderMachineTabs(app);
    syncInlineMachineCatalogState(app);
    closeModelSuggestions(app);
    setStatus(app, '已回填共享配置。');
  }

  async function searchMachineCatalog(app) {
    const form = app.querySelector('[data-nsit-catalog-search]');
    const vendor = form.elements.catalogVendor.value.trim();
    const model = form.elements.catalogModel.value.trim();
    const container = app.querySelector('[data-nsit-catalog-results]');
    if (!vendor && !model) {
      container.innerHTML = '<p class="nsit-catalog-empty">请至少输入厂商或型号。</p>';
      return;
    }
    if (!MACHINE_CATALOG_API_URL) {
      container.innerHTML = '<p class="nsit-catalog-empty">共享配置服务尚未配置。</p>';
      return;
    }
    if ((vendor && keywordLength(vendor) < 2) || (model && keywordLength(model) < 2)) {
      container.innerHTML = '<p class="nsit-catalog-empty">厂商或型号关键词至少需要 2 个字符。</p>';
      return;
    }
    container.innerHTML = '<p class="nsit-catalog-empty">正在搜索…</p>';
    try {
      const url = catalogApiUrl('v1/machine-configs/search', { vendor, model });
      const response = await fetch(url);
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || `搜索失败（HTTP ${response.status}）`);
      renderCatalogResults(app, data.records || []);
    } catch (error) {
      container.innerHTML = `<p class="nsit-catalog-empty">${escapeHtml(error.message || '搜索失败，请稍后重试。')}</p>`;
    }
  }

  function applyCatalogRecord(app, record) {
    MACHINE_CATALOG_FIELDS.forEach((name) => {
      const control = app.querySelector(`[name="${CSS.escape(name)}"]`);
      if (control) control.value = record[name] || '';
    });
    refreshVendorPicker(app.querySelector('.nsit-vendor-picker'));
    refreshTitle(app); refreshCard(app); refreshPricePreview(app); refreshRemainingTrafficValidity(app); saveDraft(app);
    saveActiveMachine(app); renderMachineTabs(app);
    syncInlineMachineCatalogState(app);
    closeMachineCatalog(app);
    setStatus(app, '已回填共享配置。');
  }

  function applyInlineMachineCatalogRecord(app, record) {
    MACHINE_CATALOG_FIELDS.forEach((name) => {
      const control = app.querySelector(`[name="${CSS.escape(name)}"]`);
      if (control) control.value = record[name] || '';
    });
    refreshVendorPicker(app.querySelector('.nsit-vendor-picker'));
    refreshTitle(app); refreshCard(app); refreshPricePreview(app); refreshRemainingTrafficValidity(app); saveDraft(app);
    saveActiveMachine(app); renderMachineTabs(app);
    syncInlineMachineCatalogState(app);
    closeModelSuggestions(app);
    setStatus(app, '已回填共享配置。');
  }

  async function syncMachineCatalog(machine) {
    if (!MACHINE_CATALOG_API_URL) return;
    const config = machineConfig(machine);
    if (MACHINE_CATALOG_FIELDS.some((name) => !config[name])) return;
    const submittedByNickname = currentNodeSeekNickname();
    if (!submittedByNickname) throw new Error('未能读取当前 NodeSeek 昵称，已跳过共享配置收录');
    const exactUrl = catalogApiUrl('v1/machine-configs/exact', config);
    const existingResponse = await fetch(exactUrl);
    const existing = await existingResponse.json().catch(() => null);
    if (!existingResponse.ok) throw new Error(existing?.error || `查询失败（HTTP ${existingResponse.status}）`);
    if (existing?.record) return { created: false, record: existing.record };
    const created = await catalogRequest('v1/machine-configs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...config, submittedByNickname }),
    });
    return { created: Boolean(created.created), record: created.record };
  }

  async function offerMissingMachineConfigs(app, machines) {
    if (!MACHINE_CATALOG_API_URL) return;
    const handled = new Set();
    for (const machine of machines) {
      const config = machineConfig(machine);
      const signature = JSON.stringify(config);
      if (!machineConfigComplete(config) || handled.has(signature)) continue;
      handled.add(signature);
      try {
        const response = await fetch(catalogApiUrl('v1/machine-configs/exact', config));
        const existing = await response.json().catch(() => null);
        if (!response.ok || existing?.record) continue;
        const outcome = await syncMachineCatalog(config);
        console.info('[NSIT] 共享配置上报结果', outcome?.created ? 'created' : 'exists');
      } catch (error) {
        console.warn('[NSIT] 共享配置检查或上报失败', error);
        setStatus(app, `配置上报失败：${error?.message || '请稍后重试'}`);
      }
    }
  }

  async function fillPost(app, mode = 'text') {
    if (app.classList.contains('nsit-generating')) return;
    setGenerating(app, true);
    try {
      saveActiveMachine(app);
      const incompleteIndex = app._nsitMachines.findIndex((machine) => machineReady(machine) && missingRequiredMachineField(machine));
      if (incompleteIndex !== -1) {
        const fieldName = missingRequiredMachineField(app._nsitMachines[incompleteIndex]);
        switchMachine(app, incompleteIndex);
        const invalidField = app.querySelector(`[name="${CSS.escape(fieldName)}"]`);
        invalidField?.focus();
        setStatus(app, `#${incompleteIndex + 1} 鸡请先填写必填项：${machineFieldLabel(fieldName)}`);
        return;
      }
      const trafficInvalidIndex = app._nsitMachines.findIndex((machine) => machineReady(machine) && remainingTrafficError(machine));
      if (trafficInvalidIndex !== -1) {
        switchMachine(app, trafficInvalidIndex);
        app.querySelector('[name="remainingTraffic"]')?.focus();
        setStatus(app, `#${trafficInvalidIndex + 1} 鸡：${remainingTrafficError(app._nsitMachines[trafficInvalidIndex])}`);
        return;
      }
      const priceMissingIndex = app._nsitMachines.findIndex((machine) => machineReady(machine) && !hasSalePrice(machine));
      if (priceMissingIndex !== -1) {
        switchMachine(app, priceMissingIndex);
        app.querySelector('[name="askingPrice"]')?.focus();
        setStatus(app, `#${priceMissingIndex + 1} 鸡请填写预出总价或预出溢价。`);
        return;
      }
      const shared = formValues(app);
      const machines = app._nsitMachines.filter(machineReady);
      if (!machines.length) {
        setStatus(app, '请至少填写一项内容。');
        return;
      }
      const generateCard = app.querySelector('[name="generateCard"]').checked;
      if (generateCard) setStatus(app, `正在生成并上传 ${machines.length} 张剩余价值卡片…`);
      const cards = generateCard ? await Promise.all(machines.map((machine) => uploadValueCard(machine, app, rateForValues(app, machine)))) : [];
      const content = mode === 'table' ? tableMarkdownForMachines(machines, app, cards, shared) : textMarkdownForMachines(machines, app, cards, shared);
      const titleField = document.querySelector('#mde-title');
      const title = app.dataset.nsitReplyMode === 'true' ? '' : machines.length > 1 ? multiMachineTitle(machines, app) : String(shared.postTitle || '').trim();
      if (title && titleField) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(titleField, title);
        titleField.dispatchEvent(new Event('input', { bubbles: true }));
        titleField.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const didFill = setEditorContent(app, content);
      if (didFill && app.dataset.nsitReplyMode !== 'true') selectTradeCategory();
      setStatus(app, didFill ? (app.dataset.nsitReplyMode === 'true' ? '已回填回帖 Markdown；请检查后手动发布。' : '已回填标题和 Markdown；请检查后手动发布。') : '未找到 NodeSeek 正文编辑器，请刷新页面后重试。');
      if (didFill) closeModal(app);
      if (didFill && app.dataset.nsitReplyMode !== 'true' && app.querySelector('[name="checkMachineConfig"]')?.checked) offerMissingMachineConfigs(app, machines);
    } catch (error) {
      console.error('[NSIT]', '生成异常', error);
      setStatus(app, `生成失败：${error?.message || '未知错误'}`);
    } finally {
      setGenerating(app, false);
    }
  }

  function setPickerOpen(picker, open) {
    picker.classList.toggle('is-open', open);
    picker.querySelector('input').setAttribute('aria-expanded', String(open));
    picker.querySelector('.nsit-picker-toggle').setAttribute('aria-expanded', String(open));
    if (!open) picker.querySelectorAll('.is-active').forEach((option) => option.classList.remove('is-active'));
  }

  function refreshVendorPicker(picker) {
    if (!picker?.classList.contains('nsit-vendor-picker')) return;
    const value = picker.querySelector('input').value;
    picker.querySelector('[data-nsit-vendor-icon]').innerHTML = vendorIconMarkup(value);
  }

  function filterPicker(picker) {
    const query = picker.querySelector('input').value.trim().toLowerCase();
    picker.querySelectorAll('[data-nsit-picker-option]').forEach((option) => {
      option.hidden = Boolean(query) && !option.dataset.value.toLowerCase().includes(query);
    });
  }

  function showAllPickerOptions(picker) {
    picker.querySelectorAll('[data-nsit-picker-option]').forEach((option) => { option.hidden = false; });
  }

  function pickerOptions(picker) {
    return Array.from(picker.querySelectorAll('[data-nsit-picker-option]')).filter((option) => !option.hidden);
  }

  function choosePickerOption(picker, value) {
    const input = picker.querySelector('input');
    input.value = value;
    refreshVendorPicker(picker);
    picker.querySelectorAll('[data-nsit-picker-option]').forEach((option) => { option.hidden = false; });
    setPickerOpen(picker, false);
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /* 抽奖 ---------------------------------------------------------------------
   * 发帖页一次性配置，发布后自动把抽奖信息写进正文；只对本标签页的下一次发布生效。
   * ------------------------------------------------------------------------- */

  let luckyArmedCache;
  let luckyWritebackRunning = false;
  let luckyStylesReady = false;

  function luckyEditorPage() {
    return Boolean(document.querySelector('#mde-title')) && !currentPostId();
  }

  // 用 localStorage 而不是 sessionStorage：发布后 NodeSeek 可能开新页签展示新帖，
  // sessionStorage 只在同一个浏览上下文里可见，跨页签会丢 armed 配置。
  // LUCKY_ARMED_KEY 自带 submitAt + 10 分钟窗口，语义仍是“单次有效”。
  function luckyReadStorage(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function luckyWriteStorage(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* 存储不可用时忽略 */ }
  }

  function luckyRemoveStorage(key) {
    try { localStorage.removeItem(key); } catch (_) { /* 存储不可用时忽略 */ }
  }

  function luckyArmedConfig() {
    if (luckyArmedCache === undefined) luckyArmedCache = luckyReadStorage(LUCKY_ARMED_KEY);
    return luckyArmedCache;
  }

  function saveLuckyArmedConfig(config) {
    luckyArmedCache = config;
    luckyWriteStorage(LUCKY_ARMED_KEY, config);
  }

  function clearLuckyArmedConfig() {
    luckyArmedCache = null;
    luckyRemoveStorage(LUCKY_ARMED_KEY);
  }

  function luckyPad(value) {
    return String(value).padStart(2, '0');
  }

  function luckyTimeText(timestamp) {
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${luckyPad(date.getMonth() + 1)}-${luckyPad(date.getDate())} ${luckyPad(date.getHours())}:${luckyPad(date.getMinutes())}`;
  }

  function luckyTimeInputValue(timestamp) {
    const date = new Date(timestamp);
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
  }

  function luckyTimestampFromInput(value) {
    const timestamp = new Date(String(value || '').trim().replace(' ', 'T')).getTime();
    return Number.isFinite(timestamp) ? timestamp : 0;
  }

  function luckyDefaultTimestamp() {
    const date = new Date(Date.now() + LUCKY_DEFAULT_HOURS * 60 * 60 * 1000);
    date.setSeconds(0, 0);
    return date.getTime();
  }

  function luckyInteger(value, fallback, minimum) {
    const text = String(value ?? '').trim();
    const number = Number(text);
    return text && Number.isFinite(number) ? Math.max(minimum, Math.floor(number)) : fallback;
  }

  function luckyNormalized(source) {
    const config = source && typeof source === 'object' ? source : {};
    const show = config.show && typeof config.show === 'object' ? config.show : {};
    const keyword = String(config.keyword || '').trim();
    const exact = String(config.exact || '').trim();
    const reply = LUCKY_REPLY_OPTIONS.some(([value]) => value === config.reply) ? config.reply : 'any';
    return {
      time: luckyInteger(config.time, luckyDefaultTimestamp(), 1),
      count: luckyInteger(config.count, 1, 1),
      start: luckyInteger(config.start, 1, 0),
      dedupe: config.dedupe !== false,
      reply: (reply === 'contains' && !keyword) || (reply === 'exact' && !exact) ? 'any' : reply,
      keyword,
      exact,
      interactions: Array.isArray(config.interactions) ? config.interactions.filter((value) => LUCKY_INTERACTION_OPTIONS.some(([key]) => key === value)) : [],
      fallback: config.fallback !== false,
      position: config.position === 'start' ? 'start' : 'end',
      heading: typeof config.heading === 'string' ? config.heading.trim() : LUCKY_DEFAULT_HEADING,
      show: { participation: show.participation !== false, time: show.time !== false, count: show.count !== false },
      title: String(config.title || '').trim(),
      insertedText: String(config.insertedText || ''),
      submitAt: Number(config.submitAt) || 0,
      createdAt: Number(config.createdAt) || Date.now(),
      // 回写重试次数：持久化在配置里，刷新页面后继续累计
      writebackAttempts: Number(config.writebackAttempts) || 0,
    };
  }

  function luckyLink(config, postId) {
    const query = [['post', postId], ['time', config.time], ['count', config.count], ['start', config.start], ['duplicate', config.dedupe ? 'false' : 'true'], ['mode', 'view']]
      .map(([key, value]) => `${key}=${value}`).join('&');
    return `https://www.nodeseek.com/lucky?${query}`;
  }

  function luckyReplyText(config) {
    if (config.reply === 'any') return '回复本帖';
    if (config.reply === 'contains') return '回复内容需包含';
    if (config.reply === 'exact') return '回复内容需为';
    return '';
  }

  function luckyInteractionText(config) {
    const parts = [];
    if (config.interactions.includes('like')) parts.push('点赞本帖');
    return parts.join('、');
  }

  function luckyParticipationText(config) {
    // 互动放在回复内容前面
    return [luckyInteractionText(config), luckyReplyText(config)].filter(Boolean).join('，且');
  }

  function luckyQuotedReply(config) {
    if (config.reply === 'contains') return config.keyword;
    if (config.reply === 'exact') return config.exact;
    return '';
  }

  function luckyHasCondition(config) {
    return config.reply !== 'any' || config.interactions.length > 0;
  }

  function luckyBlockMarkdown(config, postId) {
    const lines = [];
    if (config.show.participation) {
      const participation = luckyParticipationText(config);
      if (participation) {
        lines.push(`参与方式：${participation}`);
        const quoted = luckyQuotedReply(config);
        if (quoted) {
          lines.push(`> ${quoted}`);
          // 引用行后面要空一行，否则后面的内容会被当成引用的懒延续
          lines.push('');
        }
      }
      if (config.fallback && luckyHasCondition(config)) lines.push('不满足条件时顺延至下一位');
    }
    if (config.show.time) lines.push(`开奖时间：${luckyTimeText(config.time)}`);
    if (config.show.count) lines.push(`中奖人数：${config.count}`);
    lines.push(`开奖链接：[${LUCKY_DEFAULT_LINK_TEXT}](${luckyLink(config, postId)})`);
    return (config.heading ? [config.heading, ...lines] : lines).join('\n');
  }

  function luckyInsertContent(content, block, position) {
    const base = String(content || '').trimEnd();
    if (!base) return block;
    return position === 'start' ? `${block}\n\n${base}` : `${base}\n\n${block}`;
  }

  function luckyTriggerButton() {
    return document.querySelector('[data-nsit-lucky-trigger]');
  }

  function luckyDialogElement() {
    return document.querySelector('[data-nsit-lucky-modal]');
  }

  function luckySubmitButton() {
    const title = document.querySelector('#mde-title');
    if (!title) return null;
    const scopes = [title.closest('form'), document.querySelector('#editor-body')?.closest('form'), document].filter(Boolean);
    const seen = new Set();
    const buttons = scopes
      .flatMap((scope) => Array.from(scope.querySelectorAll('button.submit.btn, button.submit, .submit.btn, button[type="submit"], button')))
      .filter((button) => {
        if (seen.has(button)) return false;
        seen.add(button);
        return !button.closest(`#${APP_ID}`) && !button.hasAttribute('data-nsit-lucky-trigger') && !button.disabled;
      });
    return buttons.find((button) => /^\s*发布/.test(button.textContent.trim()) && !/草稿/.test(button.textContent))
      || buttons.find((button) => button.matches('button.submit.btn, button.submit, .submit.btn'))
      || buttons.find((button) => button.matches('button[type="submit"]'))
      || null;
  }

  function injectLuckyStyles() {
    if (luckyStylesReady) return;
    luckyStylesReady = true;
    injectBaseStyles();
    injectStyles(luckyStyles());
  }

  function ensureLuckyDialog() {
    let dialog = luckyDialogElement();
    if (!dialog) {
      const holder = document.createElement('div');
      holder.innerHTML = luckyDialogMarkup();
      dialog = holder.firstElementChild;
      document.body.append(...holder.children);
    }
    return dialog;
  }

  function renderLuckyTrigger() {
    const submit = luckyEditorPage() ? luckySubmitButton() : null;
    const trigger = luckyTriggerButton();
    if (!submit || !featureEnabled('lucky')) {
      trigger?.remove();
      return;
    }
    injectLuckyStyles();
    ensureLuckyDialog();
    let button = trigger;
    if (!button) {
      const holder = document.createElement('div');
      holder.innerHTML = luckyTriggerMarkup();
      button = holder.firstElementChild;
    }
    if (button.nextElementSibling !== submit) submit.before(button);
    if (!button._nsitLuckyPlaced) {
      button._nsitLuckyPlaced = true;
      const rect = button.getBoundingClientRect();
      const submitRect = submit.getBoundingClientRect();
      // 发布按钮通常靠 margin-left:auto 贴右边，这段空档会落在两个按钮之间；
      // 把 auto 外边距让给抽奖配置按钮，发布按钮位置不变，抽奖配置紧贴它左边
      if (rect.width && submitRect.width && submitRect.left - rect.right > 48) {
        submit.style.marginLeft = '0';
        button.style.marginLeft = 'auto';
        button.style.marginRight = '8px';
      }
    }
    const label = button.querySelector('[data-nsit-lucky-trigger-label]');
    const stored = luckyArmedConfig();
    const config = stored ? luckyNormalized(stored) : null;
    if (config) {
      const title = document.querySelector('#mde-title')?.value.trim() || '';
      if (title !== config.title) saveLuckyArmedConfig({ ...config, title });
    }
    const armed = Boolean(config);
    const nextTitle = armed ? `${luckyTimeText(config.time)} 开奖 · ${config.count} 份，点击修改本次抽奖` : '设置本次发布的抽奖';
    const nextLabel = armed ? `抽奖配置 ${luckyTimeText(config.time).slice(5)} · ${config.count} 份` : '抽奖配置';
    if (button.getAttribute('data-nsit-lucky-armed') !== (armed ? '' : null)) {
      if (armed) button.setAttribute('data-nsit-lucky-armed', '');
      else button.removeAttribute('data-nsit-lucky-armed');
    }
    if (button.title !== nextTitle) button.title = nextTitle;
    if (label && label.textContent !== nextLabel) label.textContent = nextLabel;
  }

  function luckyDialogStatus(message) {
    const node = luckyDialogElement()?.querySelector('[data-nsit-lucky-status]');
    if (node) node.textContent = message || '';
  }

  function luckyFieldValues() {
    const dialog = luckyDialogElement();
    const field = (selector) => dialog?.querySelector(selector) || null;
    const reply = field('[name="luckyReply"]:checked')?.value || 'any';
    const replyText = field('[data-nsit-lucky-reply-text]')?.value || '';
    return {
      time: luckyTimestampFromInput(field('[data-nsit-lucky-time]')?.value),
      count: field('[name="luckyCount"]')?.value,
      start: field('[name="luckyStart"]')?.value,
      dedupe: Boolean(field('[name="luckyDedupe"]')?.checked),
      reply,
      keyword: reply === 'contains' ? replyText : '',
      exact: reply === 'exact' ? replyText : '',
      interactions: Array.from(dialog?.querySelectorAll('[name="luckyInteraction"]:checked') || []).map((input) => input.value),
      fallback: Boolean(field('[data-nsit-lucky-fallback]')?.checked),
      position: field('[name="luckyPosition"]:checked')?.value || 'end',
      heading: field('[name="luckyHeading"]')?.value ?? LUCKY_DEFAULT_HEADING,
      show: {
        participation: Boolean(field('[data-nsit-lucky-show="participation"]')?.checked),
        time: Boolean(field('[data-nsit-lucky-show="time"]')?.checked),
        count: Boolean(field('[data-nsit-lucky-show="count"]')?.checked),
      },
    };
  }

  // 距开奖时间还有多久，精确到分钟；已过或未填则不显示
  function luckyCountdownText(timestamp) {
    const target = Number(timestamp) || 0;
    if (!target) return '';
    const diff = target - Date.now();
    if (diff <= 0) return '';
    // 向上取整到分钟：还剩几十秒时显示"1 分钟"，不会出现"0 分钟"；
    // 选整点（比如正好一小时后）也不会因几百毫秒误差显示成"59 分钟"
    const minutes = Math.ceil(diff / 60000);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const mins = minutes % 60;
    // 为 0 的较大单位不显示，避免"1 天 0 小时"这种啰嗦写法
    if (days > 0) return `还剩 ${days} 天${hours ? ` ${hours} 小时` : ''}`;
    if (hours > 0) return `还剩 ${hours} 小时${mins ? ` ${mins} 分钟` : ''}`;
    return `还剩 ${mins} 分钟`;
  }

  function syncLuckyDialog() {
    const dialog = luckyDialogElement();
    if (!dialog) return;
    const countdown = dialog.querySelector('[data-nsit-lucky-countdown]');
    if (countdown) {
      countdown.textContent = luckyCountdownText(luckyTimestampFromInput(dialog.querySelector('[data-nsit-lucky-time]')?.value));
    }
    const reply = dialog.querySelector('[name="luckyReply"]:checked')?.value || 'any';
    const replyText = dialog.querySelector('[data-nsit-lucky-reply-text]');
    if (replyText) {
      replyText.hidden = reply === 'any';
      replyText.placeholder = reply === 'exact' ? '回复需要填写的内容（完全一致）' : '回复需要包含的文字';
    }
    const interactions = Array.from(dialog.querySelectorAll('[name="luckyInteraction"]:checked')).map((input) => input.value);
    const fallback = dialog.querySelector('[data-nsit-lucky-fallback]');
    if (fallback) fallback.closest('label').hidden = !luckyHasCondition({ reply, interactions });
    const preview = dialog.querySelector('[data-nsit-lucky-preview]');
    if (preview) preview.textContent = luckyBlockMarkdown(luckyNormalized(luckyFieldValues()), LUCKY_POST_ID_PLACEHOLDER);
  }

  function openLuckyDialog() {
    const dialog = ensureLuckyDialog();
    const config = luckyNormalized(luckyArmedConfig());
    const setValue = (selector, value) => {
      const node = dialog.querySelector(selector);
      if (node) node.value = value;
    };
    const setChecked = (selector, checked) => {
      const node = dialog.querySelector(selector);
      if (node) node.checked = checked;
    };
    injectLuckyStyles();
    setValue('[data-nsit-lucky-time]', luckyTimeInputValue(config.time));
    setValue('[name="luckyCount"]', String(config.count));
    setValue('[name="luckyStart"]', String(config.start));
    setValue('[data-nsit-lucky-reply-text]', config.keyword || config.exact);
    setValue('[name="luckyHeading"]', config.heading);
    setChecked('[name="luckyDedupe"]', config.dedupe);
    dialog.querySelectorAll('[name="luckyReply"]').forEach((input) => { input.checked = input.value === config.reply; });
    dialog.querySelectorAll('[name="luckyInteraction"]').forEach((input) => { input.checked = config.interactions.includes(input.value); });
    dialog.querySelectorAll('[name="luckyPosition"]').forEach((input) => { input.checked = input.value === config.position; });
    setChecked('[data-nsit-lucky-fallback]', config.fallback);
    dialog.querySelectorAll('[data-nsit-lucky-show]').forEach((input) => { input.checked = config.show[input.dataset.nsitLuckyShow] !== false; });
    dialog.classList.add('is-open');
    dialog.setAttribute('aria-hidden', 'false');
    luckyTriggerButton()?.setAttribute('aria-expanded', 'true');
    luckyDialogStatus('');
    syncLuckyDialog();
  }

  function closeLuckyDialog() {
    const dialog = luckyDialogElement();
    if (!dialog) return;
    closeLuckyConfirm();
    dialog.classList.remove('is-open');
    dialog.setAttribute('aria-hidden', 'true');
    luckyTriggerButton()?.setAttribute('aria-expanded', 'false');
    luckyDialogStatus('');
  }

  let pendingLuckySave = null;

  function luckyConfirmElement() {
    return document.querySelector('[data-nsit-lucky-confirm]');
  }

  function closeLuckyConfirm() {
    pendingLuckySave = null;
    luckyConfirmElement()?.classList.remove('is-open');
  }

  function saveLuckyFromDialog(mode = 'auto') {
    const values = luckyFieldValues();
    const config = luckyNormalized(values);
    if (!values.time) { luckyDialogStatus('请选择开奖时间。'); return; }
    if (config.time <= Date.now()) { luckyDialogStatus('开奖时间需要晚于当前时间。'); return; }
    if (values.reply === 'contains' && !config.keyword) { luckyDialogStatus('请填写回复需要包含的文字。'); return; }
    if (values.reply === 'exact' && !config.exact) { luckyDialogStatus('请填写回复需要填写的内容。'); return; }
    const previousConfig = luckyArmedConfig();
    const saved = {
      ...config,
      insertedText: String(previousConfig?.insertedText || ''),
      title: document.querySelector('#mde-title')?.value.trim() || '',
      createdAt: Date.now(),
      submitAt: 0,
    };
    if (mode === 'auto' && luckyTemplateNeedsConfirm(saved)) {
      pendingLuckySave = saved;
      luckyConfirmElement()?.classList.add('is-open');
      return;
    }
    if (mode === 'keep') saved.insertedText = '';
    else if (applyLuckyTemplate(saved, mode)) saved.insertedText = luckyTemplateBlock(saved);
    else {
      saveLuckyArmedConfig(saved);
      renderLuckyTrigger();
      luckyDialogStatus('未找到正文编辑器：配置已保存，发布后会写进正文。');
      return;
    }
    closeLuckyConfirm();
    saveLuckyArmedConfig(saved);
    renderLuckyTrigger();
    closeLuckyDialog();
  }

  function luckyNoticeElement() {
    let notice = document.querySelector('[data-nsit-lucky-notice]');
    if (notice) return notice;
    injectLuckyStyles();
    notice = document.createElement('div');
    notice.className = 'nsit-lucky-notice';
    notice.dataset.nsitLuckyNotice = '';
    notice.innerHTML = '<p data-nsit-lucky-notice-text></p><code data-nsit-lucky-notice-link hidden></code><div class="nsit-lucky-notice-actions"><button type="button" data-nsit-lucky-action="copy-link">复制链接</button><button type="button" data-nsit-lucky-action="close-notice">关闭</button></div>';
    document.body.append(notice);
    return notice;
  }

  function showLuckyNotice(message, { link = '', sticky = false, tone = 'info' } = {}) {
    const notice = luckyNoticeElement();
    notice.dataset.nsitLuckyTone = tone;
    notice.querySelector('[data-nsit-lucky-notice-text]').textContent = message;
    const linkNode = notice.querySelector('[data-nsit-lucky-notice-link]');
    linkNode.textContent = link;
    linkNode.hidden = !link;
    notice.querySelector('[data-nsit-lucky-action="copy-link"]').hidden = !link;
    notice.classList.add('is-open');
    clearTimeout(notice._nsitLuckyTimer);
    if (!sticky) notice._nsitLuckyTimer = setTimeout(() => notice.classList.remove('is-open'), 6000);
  }

  function hideLuckyNotice() {
    luckyNoticeElement().classList.remove('is-open');
  }

  function luckyCopyText(text) {
    if (!text) return;
    const fallback = () => {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.append(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
      } catch (_) { /* 复制不可用时用户可手动选中链接 */ }
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(fallback);
      return;
    }
    fallback();
  }

  function luckyPostTitle() {
    const element = document.querySelector('.post-title');
    if (element?.textContent?.trim()) return element.textContent.trim();
    return document.title.replace(/\s*[-–]\s*NodeSeek\s*$/i, '').trim();
  }

  function luckyTitleKey(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function luckyFirstFloor() {
    return document.querySelector('.content-item[id="0"]')
      || Array.from(document.querySelectorAll('.content-item')).find((item) => item.querySelector('.floor-link[href="#0"]'))
      || null;
  }

  // 只有正文里确实写着占位符（模板块真的在帖子里）才需要回写，否则照常发布
  function luckyPostHasPlaceholder() {
    const firstFloor = luckyFirstFloor();
    if (!firstFloor) return false;
    return firstFloor.innerHTML.includes(LUCKY_POST_ID_PLACEHOLDER) || firstFloor.textContent.includes(LUCKY_POST_ID_PLACEHOLDER);
  }

  function luckyEditAction() {
    const firstFloor = luckyFirstFloor();
    return Array.from(firstFloor?.querySelectorAll('.comment-menu .menu-item') || []).find((item) => item.textContent.trim() === '编辑') || null;
  }

  // NS 的编辑接口是 POST /api/content/edit-discussion，请求头 csrf-token 由前端自行生成
  // （随机 16 位串，不依赖服务端下发），所以可以直接调接口，不必走
  // 「点编辑按钮 → 等弹窗 → 填表单 → 点提交」那套脆弱的 UI 自动化。
  function luckyRandomToken(length = 16) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let token = '';
    for (let index = 0; index < length; index += 1) {
      token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return token;
  }

  function luckyPostRankFromConfig(postId) {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const postData = pageWindow.__config__?.postData;
    if (!postData) return 0;
    if (postId && String(postData.postId || '') !== String(postId)) return 0;
    const rank = Number(postData.rank);
    return Number.isFinite(rank) ? rank : 0;
  }

  // NS 提交编辑时总会带上 title，这里保持一致：不传空会让接口报错或把标题清掉
  function luckyPostTitleFromConfig(postId) {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const postData = pageWindow.__config__?.postData;
    if (postData && (!postId || String(postData.postId || '') === String(postId))) {
      const fromConfig = String(postData.title || '').trim();
      if (fromConfig) return fromConfig;
    }
    return luckyAnnounceTargetTitle();
  }

  // NS 编辑成功后自己会 location.reload()；走接口改完数据也要刷新，
  // 否则页面还显示旧的标题/正文，用户以为没生效
  function luckyRefreshPostView() {
    try {
      location.reload();
    } catch (_) {
      /* 测试环境不支持导航时忽略 */
    }
  }

  // 直接调编辑接口改标题和正文；成功返回 true
  async function luckyEditPostViaApi({ postId, title = '', content = '' } = {}) {
    const id = Number(postId);
    if (!Number.isInteger(id) || id <= 0) throw new Error('帖子 ID 无效');
    if (!content) throw new Error('正文内容为空');
    const body = {
      content,
      mode: 'edit-discussion',
      postId: id,
      // title 必传：沿用当前标题，避免被清空
      title: title || luckyPostTitleFromConfig(postId),
      rank: luckyPostRankFromConfig(postId),
    };
    const response = await fetch('/api/content/edit-discussion', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'csrf-token': luckyRandomToken(16),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`编辑接口返回 ${response.status}`);
    const payload = await response.json().catch(() => null);
    if (!payload?.success) throw new Error(payload?.message || '编辑接口未返回成功');
    return true;
  }

  // NS 把整个帖子的数据挂在页面全局变量上：__config__.postData.comments[0].markdown
  // 就是 #0 楼正文的 Markdown 源码。直接读它比读编辑弹窗里的编辑器可靠得多：
  // 编辑器是异步灌内容的，读早了会拿到空串。
  function luckyPostMarkdownFromConfig(postId) {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const postData = pageWindow.__config__?.postData;
    if (!postData) return '';
    // 页面 data 可能还是上一篇帖子的（跳转场景），用 postId 校验一下
    if (postId && String(postData.postId || '') !== String(postId)) return '';
    const comments = postData.comments;
    if (!Array.isArray(comments)) return '';
    const first = comments.find((comment) => Number(comment?.floorIndex) === 0) || comments[0];
    return typeof first?.markdown === 'string' ? first.markdown : '';
  }

  function luckyEditorWithin(scopeRoot) {
    const scope = scopeRoot || (document.querySelector('#editor-body') ? document : null);
    if (!scope) return null;
    const container = scope.querySelector('#editor-body') || scope.querySelector('.md-editor') || scope.querySelector('.CodeMirror')?.closest('.md-editor') || scope;
    const codeMirror = container.matches?.('.CodeMirror') ? container : container.querySelector?.('.CodeMirror');
    if (codeMirror?.CodeMirror) return codeMirror;
    if (container.matches?.('textarea')) return container;
    return container.querySelector?.('textarea') || null;
  }

  function luckyTemplateBlock(config) {
    return luckyBlockMarkdown(config, LUCKY_POST_ID_PLACEHOLDER);
  }

  function luckyTemplateLinkLine(config) {
    return `开奖链接：[${LUCKY_DEFAULT_LINK_TEXT}](${luckyLink(config, LUCKY_POST_ID_PLACEHOLDER)})`;
  }

  // 从正文里去掉旧的那块抽奖模板（用于「强制覆盖」）：从带占位符的那行往上吃掉连续的模板行
  function stripLuckyTemplate(content) {
    const lines = String(content || '').split('\n');
    const index = lines.findIndex((line) => line.includes(LUCKY_POST_ID_PLACEHOLDER));
    if (index < 0) return content;
    const templateLine = /^(#{1,6}\s|>\s?|参与方式：|互动：|不满足条件时顺延至下一位|开奖时间：|中奖人数：|开奖链接：)/;
    let start = index;
    while (start > 0) {
      const previous = lines[start - 1];
      if (templateLine.test(previous)) { start -= 1; continue; }
      if (previous.trim() === '' && start - 2 >= 0 && templateLine.test(lines[start - 2])) { start -= 1; continue; }
      break;
    }
    lines.splice(start, index - start + 1);
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // 保存抽奖配置时，把整块模板写进正文；再次保存时替换上一次插入的内容，不重复堆叠
  function applyLuckyTemplate(config, mode = 'auto') {
    const editor = luckyEditorWithin(null);
    if (!editor) return false;
    const current = luckyEditorValue(editor);
    const block = luckyTemplateBlock(config);
    const previous = String(config.insertedText || '');
    let next;
    if (mode === 'overwrite') next = luckyInsertContent(stripLuckyTemplate(current), block, config.position);
    else if (previous && current.includes(previous)) next = current.replace(previous, block);
    else if (current.includes(LUCKY_POST_ID_PLACEHOLDER)) {
      const linkLine = luckyTemplateLinkLine(config);
      next = current.split('\n').map((line) => (line.includes(LUCKY_POST_ID_PLACEHOLDER) ? linkLine : line)).join('\n');
    } else next = luckyInsertContent(current, block, config.position);
    if (next !== current) luckySetEditorValue(editor, next);
    return true;
  }

  // 判断这次保存会不会和正文里已有的模板打架：能整块匹配就直接替换，匹配不上才需要用户确认
  function luckyTemplateNeedsConfirm(config) {
    const editor = luckyEditorWithin(null);
    if (!editor) return false;
    const current = luckyEditorValue(editor);
    const previous = String(config.insertedText || '');
    if (previous && current.includes(previous)) return false;
    return Boolean(previous) || current.includes(LUCKY_POST_ID_PLACEHOLDER);
  }

  // 发帖页把模板写进正文时用：那里是草稿编辑器，没有接口可调，只能直接写编辑器
  function luckyEditorValue(editor) {
    if (editor?.CodeMirror?.getValue) return editor.CodeMirror.getValue();
    return editor?.value || '';
  }

  function luckySetEditorValue(editor, content) {
    if (editor?.CodeMirror?.setValue) {
      editor.CodeMirror.setValue(content);
      return true;
    }
    if (editor?.value === undefined) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    if (setter) setter.call(editor, content);
    else editor.value = content;
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    editor.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function luckyWritebackTarget(config) {
    if (document.querySelector('#mde-title')) return false;
    const now = Date.now();
    const armedAt = Number(config.createdAt) || 0;
    const recent = Boolean(config.submitAt) && now - config.submitAt <= LUCKY_SUBMIT_WINDOW;
    const stillFresh = armedAt && now - armedAt <= LUCKY_SUBMIT_WINDOW;
    const stored = luckyTitleKey(config.title);
    if (!stored) return recent || stillFresh;
    return recent || stillFresh || stored === luckyTitleKey(luckyPostTitle());
  }

  // 把模板里的 __POST_ID__ 换成真实 ID，或者把模板块追加/插入正文
  function luckyWritebackContent(config, postId, current) {
    if (current.includes(LUCKY_POST_ID_PLACEHOLDER)) {
      return current.split(LUCKY_POST_ID_PLACEHOLDER).join(postId);
    }
    if (current.includes(`lucky?post=${postId}`)) return current;
    return luckyInsertContent(current, luckyBlockMarkdown(config, postId), config.position);
  }

  // 成功后清配置；失败时保留，刷新页面还能重试（但同一帖最多重试 N 次，避免死循环）
  const LUCKY_WRITEBACK_MAX_ATTEMPTS = 3;

  async function performLuckyWriteback(config, postId) {
    luckyWritebackRunning = true;
    const link = luckyLink(config, postId);
    try {
      // 正文优先取页面全局变量，拿不到再退回 DOM 文本
      const fromConfig = luckyPostMarkdownFromConfig(postId);
      const current = fromConfig || luckyFirstFloor()?.querySelector('.post-content')?.textContent || '';
      if (!current) throw new Error('没有取到正文内容');
      const next = luckyWritebackContent(config, postId, current);
      await luckyEditPostViaApi({ postId, content: next });
      // 只有真的提交成功才清掉一次性配置
      clearLuckyArmedConfig();
      // 记一条自己发起的抽奖，供右侧「抽奖 / 中奖」通知使用
      recordOwnLuckyDraw(config, postId);
      // 数据已落库，刷新页面让正文显示出来
      luckyRefreshPostView();
    } catch (error) {
      console.warn('[NSIT] 抽奖回写失败', error);
      const attempts = Number(config.writebackAttempts || 0) + 1;
      if (attempts >= LUCKY_WRITEBACK_MAX_ATTEMPTS) {
        // 重试太多次就放弃并清配置，避免每次开页面都弹提示
        clearLuckyArmedConfig();
        showLuckyNotice('抽奖信息没有自动写进帖子，请打开帖子手动补充开奖链接：', { link, sticky: true, tone: 'error' });
      } else {
        // 保留配置并在下次进入帖子时再试一次
        saveLuckyArmedConfig({ ...config, writebackAttempts: attempts });
      }
    } finally {
      luckyWritebackRunning = false;
    }
  }

  function runLuckyWriteback() {
    if (luckyWritebackRunning) return;
    const postId = currentPostId();
    if (!postId) return;
    const stored = luckyArmedConfig();
    if (!stored) return;
    const config = luckyNormalized(stored);
    if (!luckyWritebackTarget(config)) return;
    if (!luckyPostHasPlaceholder()) return;
    performLuckyWriteback(config, postId);
  }

  function showLuckyWritebackResult() {
    if (luckyWritebackRunning) return;
    const record = luckyReadStorage(LUCKY_DONE_KEY);
    if (!record || String(record.postId) !== currentPostId()) return;
    luckyRemoveStorage(LUCKY_DONE_KEY);
  }

  function markLuckySubmitAttempt() {
    const config = luckyArmedConfig();
    if (!config) return;
    saveLuckyArmedConfig({ ...config, submitAt: Date.now() });
  }

  function installLuckyRuntime() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    if (pageWindow[LUCKY_RUNTIME_KEY]) return;
    pageWindow[LUCKY_RUNTIME_KEY] = true;
    if (luckyEditorPage()) {
      // 抽奖配置只对当前这次发帖有效：重新打开或刷新发帖页都从头开始，
      // 除非 10 分钟内刚配置过 / 刚点过发布（可能被校验拦下重载）
      const stored = luckyReadStorage(LUCKY_ARMED_KEY);
      const fresh = Number(stored?.createdAt) && Date.now() - Number(stored.createdAt) <= LUCKY_SUBMIT_WINDOW;
      const submitted = Number(stored?.submitAt) && Date.now() - Number(stored.submitAt) <= LUCKY_SUBMIT_WINDOW;
      if (stored && !fresh && !submitted) luckyRemoveStorage(LUCKY_ARMED_KEY);
    }
    document.addEventListener('click', (event) => {
      const action = event.target.closest('[data-nsit-lucky-action]')?.dataset.nsitLuckyAction || '';
      if (event.target.closest('[data-nsit-lucky-trigger]')) {
        if (luckyDialogElement()?.classList.contains('is-open')) closeLuckyDialog();
        else openLuckyDialog();
        return;
      }
      if (action === 'close') { closeLuckyDialog(); return; }
      if (action === 'save') { saveLuckyFromDialog(); return; }
      if (action === 'confirm-keep') { if (pendingLuckySave) saveLuckyFromDialog('keep'); return; }
      if (action === 'confirm-overwrite') { if (pendingLuckySave) saveLuckyFromDialog('overwrite'); return; }
      if (action === 'confirm-cancel') { closeLuckyConfirm(); return; }
      if (action === 'close-notice') { hideLuckyNotice(); return; }
      if (action === 'copy-link') {
        luckyCopyText(luckyNoticeElement().querySelector('[data-nsit-lucky-notice-link]')?.textContent || '');
        return;
      }
      if (event.target.matches('[data-nsit-lucky-time]') && typeof event.target.showPicker === 'function') {
        try { event.target.showPicker(); } catch (_) { /* 已由浏览器打开或当前环境不允许 */ }
      }
      if (event.target.matches('[data-nsit-lucky-modal]')) closeLuckyDialog();
      if (event.target.matches('[data-nsit-lucky-confirm]')) closeLuckyConfirm();
    });
    document.addEventListener('input', (event) => {
      if (event.target.closest('[data-nsit-lucky-modal]')) syncLuckyDialog();
    });
    document.addEventListener('change', (event) => {
      if (event.target.closest('[data-nsit-lucky-modal]')) syncLuckyDialog();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && luckyConfirmElement()?.classList.contains('is-open')) { closeLuckyConfirm(); return; }
      if (event.key === 'Escape' && luckyDialogElement()?.classList.contains('is-open')) closeLuckyDialog();
    });
    document.addEventListener('click', (event) => {
      const button = event.target.closest('button, input[type="submit"], a');
      if (!button || button.closest(`#${APP_ID}`) || button.hasAttribute('data-nsit-lucky-trigger')) return;
      if (!document.querySelector('#mde-title')) return;
      if (!/^\s*(发布|发帖|提交)/.test(button.textContent.trim())) return;
      markLuckySubmitAttempt();
    }, true);
    document.addEventListener('submit', (event) => {
      if (!document.querySelector('#mde-title') || !luckyArmedConfig()) return;
      if (event.target.closest?.(`#${APP_ID}`)) return;
      markLuckySubmitAttempt();
    }, true);
    // 回帖参与：按下「发布评论」就记为参与。未中奖的记录对用户不可见，
    // 所以不需要确认回帖是否成功；开奖后比对名单，没中奖直接清掉。
    document.addEventListener('click', (event) => {
      const button = event.target.closest('button, input[type="submit"], a');
      if (!button || button.closest(`#${APP_ID}`)) return;
      // 只认回帖场景：当前是帖子页、且不在发帖页
      if (!currentPostId() || document.querySelector('#mde-title')) return;
      if (!/^\s*(发布评论|回帖|回复)/.test(button.textContent.trim())) return;
      const draw = luckyDrawForReply();
      // 只记「参与别人的抽奖」。在自己发起的帖子里回复不算参与 ——
      // 否则会把 participated 改成 true，这条就从「我发起的抽奖」里消失了。
      if (draw && !luckyIsOwnDraw()) recordParticipation(draw);
    }, true);
  }

  /* 抽奖通知 ---------------------------------------------------------------
   * 只记录本脚本经手发起的抽奖（发布时写入），不回溯历史帖子。
   * - 「抽奖」：徽标 = 已开奖但正文里还没 @ 中奖人的帖子数
   * - 「中奖」：徽标 = 已开奖且我在中奖名单里、还没点开看过的帖子数
   * 中奖名单直接读 NS 自己的开奖页面（同源 iframe），不复刻抽奖算法。
   * ------------------------------------------------------------------------- */

  let luckyNotifyStylesReady = false;
  let luckyNotifyRecordsCache;
  let luckyNotifyChecking = false;

  // lucky 页也匹配本脚本，读名单用的隐藏 iframe 会让脚本在里层再跑一遍。
  // 不加这道判断，就会不断套娃创建 iframe。
  function luckyNotifyTopFrame() {
    try {
      return window.top === window.self;
    } catch (_) {
      return false;
    }
  }

  function luckyNotifyReadStorage() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LUCKY_RECORDS_KEY) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  // 每次都直接读 localStorage：渲染函数挂在 MutationObserver 上，
  // 内存缓存会和另一页签/发布流程的写入形成竞态，把刚亮起的徽标又擦掉。
  // 记录只有几条 JSON，直接读没有性能问题。
  function luckyNotifyRecords() {
    const fresh = luckyNotifyReadStorage();
    luckyNotifyRecordsCache = fresh;
    return fresh;
  }

  function luckyNotifyWriteRecords(records) {
    luckyNotifyRecordsCache = records;
    try { localStorage.setItem(LUCKY_RECORDS_KEY, JSON.stringify(records)); } catch (_) { /* 存储不可用时忽略 */ }
  }

  // 「我发起的抽奖」统一写入：抽奖配置发布后、以及进帖子从开奖链接解析到，
  // 两条来源都走这里，保证参数与状态字段的语义完全一致。
  // 参数没变 → 保留已拉到的名单和已读状态；参数变了 → 整组作废重来。
  function upsertOwnDraw(draw) {
    if (!draw || !/^\d+$/.test(String(draw.postId))) return false;
    const id = String(draw.postId);
    const records = { ...luckyNotifyRecords() };
    const previous = records[id];
    const next = {
      postId: id,
      // 归一化放在汇合点：无论来自抽奖配置还是链接解析，存进记录的都是毫秒
      time: luckyNormalizeTimestamp(draw.time),
      count: Number(draw.count) || 1,
      start: Number(draw.start) || 1,
      dedupe: draw.dedupe !== false,
    };
    const sameParams = Boolean(previous)
      && previous.time === next.time && previous.count === next.count
      && previous.start === next.start && previous.dedupe === next.dedupe;
    if (sameParams) return false;
    records[id] = {
      ...next,
      // 参与别人的抽奖不会被这里覆盖：那是另一条来源，participated 语义不同
      participated: previous?.participated === true,
      winners: null,
      checkedAt: 0,
      wonAt: 0,
      wonSeen: 0,
      announced: 0,
    };
    luckyNotifyWriteRecords(records);
    renderLuckyNotifyEntries();
    return true;
  }

  // 抽奖配置发布成功后调用
  function recordOwnLuckyDraw(config, postId) {
    const id = String(postId || '').trim();
    if (!/^\d+$/.test(id)) return;
    upsertOwnDraw({ postId: id, ...luckyNormalized(config) });
  }

  function luckyNotifyList() {
    return Object.values(luckyNotifyRecords())
      .filter((item) => item && /^\d+$/.test(String(item.postId)))
      .sort((left, right) => Number(right.time || 0) - Number(left.time || 0));
  }

  function luckyNotifyRevealed(item) {
    return Number(item?.time || 0) > 0 && Date.now() >= Number(item.time) + LUCKY_NOTIFY_REVEAL_SLACK;
  }

  function luckyNotifyWinners(item) {
    return Array.isArray(item?.winners) ? item.winners.filter((winner) => winner && winner.id) : null;
  }

  function luckyNotifyLuckyUrl(item) {
    return luckyLink({ time: item.time, count: item.count, start: item.start, dedupe: item.dedupe }, item.postId);
  }

  // 从一段 markdown 里解析开奖链接
  // 开奖时间统一成毫秒。NS 官方链接用 13 位毫秒，但手动贴的链接常见 10 位秒级，
  // 直接当毫秒用会让「还没开奖」被判断成「已开奖」。
  function luckyNormalizeTimestamp(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return 0;
    // 10 位（秒）→ 毫秒；13 位及以上原样返回
    return num < 1e11 ? Math.round(num * 1000) : Math.round(num);
  }

  function luckyParseLinkFromText(text) {
    const match = String(text || '').match(/https?:\/\/[^\s)]*\/lucky\?[^\s)]*/)
      || String(text || '').match(/\/lucky\?[^\s)]*/);
    if (!match) return null;
    let url = null;
    try { url = new URL(match[0], location.origin); } catch (_) { return null; }
    if (!url.searchParams.get('post')) return null;
    const num = (key, fallback) => {
      const value = Number(url.searchParams.get(key));
      return Number.isFinite(value) ? value : fallback;
    };
    return {
      postId: String(num('post', 0)),
      time: luckyNormalizeTimestamp(url.searchParams.get('time')),
      count: num('count', 1),
      start: num('start', 1),
      dedupe: url.searchParams.get('duplicate') !== 'true',
    };
  }

  // 判断当前帖子是不是抽奖贴，并取到开奖参数。
  // ① 优先从 __config__.postData 找楼层 0 的 markdown 解析（进非第一页时没有 0 楼）
  // ② 没有 0 楼时，用帖子 ID 拼开奖地址补拉第 1 页解析
  // 关键：postData.postId 在任何分页都可用，所以"是不是抽奖贴"总能判断
  function luckyCurrentDraw() {
    const postId = currentPostId();
    if (!postId) return null;
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const postData = pageWindow.__config__?.postData;
    const samePost = postData && String(postData.postId || '') === String(postId);
    // ① 当前页有 0 楼数据：直接解析
    if (samePost && Array.isArray(postData.comments)) {
      const floor0 = postData.comments.find((item) => Number(item?.floorIndex) === 0);
      const parsed = floor0 ? luckyParseLinkFromText(floor0.markdown) : null;
      if (parsed && parsed.postId === String(postId)) return parsed;
    }
    // ①b 退而用 DOM 里的 0 楼
    const domFloor = luckyFirstFloor();
    if (domFloor) {
      const parsed = luckyParseLinkFromText(domFloor.querySelector('a[href*="/lucky?"]')?.getAttribute('href') || '');
      if (parsed && parsed.postId === String(postId)) return parsed;
    }
    // ② 非第一页：拿不到 0 楼，交给上层补拉
    return null;
  }

  // 非第一页时的兜底：补拉第 1 页，解析出完整开奖参数
  async function luckyFetchDrawFromPostPage(postId) {
    try {
      const response = await fetch(`/post-${postId}-1`, { credentials: 'same-origin' });
      if (!response.ok) return null;
      const html = await response.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const floor0 = doc.querySelector('.content-item[id="0"] .post-content')
        || doc.querySelector('.content-item[id="0"]');
      if (!floor0) return null;
      // 从 a[href] 读：直接读 innerHTML 会拿到 HTML 实体（&amp;）和尾随标签
      const href = floor0.querySelector('a[href*="/lucky?"]')?.getAttribute('href') || '';
      const parsed = luckyParseLinkFromText(href);
      return parsed && parsed.postId === String(postId) ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  // 非第一页时本页没有 0 楼，补拉第 1 页解析开奖参数，并缓存结果。
  // 不这样做的话，在 2 页以后回复别人就记不到参与。
  let luckyDrawCache = { postId: '', draw: null, resolved: false };

  // 判断当前帖是不是「我发起的抽奖」：我是楼主 + 帖子里有有效开奖链接。
  // 不看是否走过抽奖配置 —— 手动发起、后来补开奖链接的同样要跟踪。
  function luckyIsOwnDraw() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const postData = pageWindow.__config__?.postData;
    if (!postData) return false;
    const ownId = String(currentNodeSeekUserId() || '');
    if (!ownId) return false;
    const opUid = String(postData.op?.uid || '');
    if (!opUid) return false;
    return opUid === ownId;
  }

  async function resolveCurrentDraw() {
    const postId = currentPostId();
    if (!postId) return null;
    if (luckyDrawCache.postId !== postId) luckyDrawCache = { postId, draw: null, resolved: false };
    let draw = luckyCurrentDraw();
    if (!draw && !luckyDrawCache.resolved) {
      luckyDrawCache.resolved = true;
      draw = await luckyFetchDrawFromPostPage(postId);
      luckyDrawCache.draw = draw || null;
    }
    draw = draw || (luckyDrawCache.postId === postId ? luckyDrawCache.draw : null);
    // 我发起的抽奖：补一条跟踪记录（开奖检查、公布按钮都依赖它）
    if (draw && luckyIsOwnDraw()) trackOwnDrawFromPage(draw);
    return draw;
  }

  // 进帖子解析到开奖链接时补记「我发起的抽奖」；参数一致时不重复写
  function trackOwnDrawFromPage(draw) {
    upsertOwnDraw(draw);
  }

  // 点击回复时用：本页解析得到就直接用，否则用已解析好的缓存
  function luckyDrawForReply() {
    const postId = currentPostId();
    if (!postId) return null;
    const direct = luckyCurrentDraw();
    if (direct) return direct;
    return luckyDrawCache.postId === postId ? luckyDrawCache.draw : null;
  }

  // 点击「发布评论」就记为参与，不再确认回帖是否真的成功：
  // 未中奖的参与记录对用户完全不可见（「中奖」弹窗只列名单含我的，「抽奖」徽标只算我发起的），
  // 所以"记错"没有任何用户可见的代价；开奖后比对名单，没中奖直接清掉。
  function recordParticipation(draw) {
    if (!draw || !/^\d+$/.test(String(draw.postId))) return;
    if (Number(draw.time) <= Date.now()) return;
    const records = { ...luckyNotifyRecords() };
    const previous = records[draw.postId] || {};
    // 已有记录就不动，避免重复点击把已拉到的名单清掉
    if (previous.participated) return;
    // 兜底：这条已经标记为「我发起的抽奖」，不能改写成参与（会从弹窗里消失）
    if (previous.postId && previous.participated === false) return;
    records[draw.postId] = {
      ...previous,
      ...draw,
      winners: previous.winners ?? null,
      checkedAt: Number(previous.checkedAt) || 0,
      wonAt: Number(previous.wonAt) || 0,
      wonSeen: Number(previous.wonSeen) || 0,
      announced: Number(previous.announced) || 0,
      participated: true,
      participatedAt: Date.now(),
    };
    luckyNotifyWriteRecords(records);
    renderLuckyNotifyEntries();
  }

  // 徽标：已开奖、有人中奖，但正文里还没 @ 全部中奖人
  function luckyNotifyPendingAnnounceCount(source = luckyNotifyRecords()) {
    return Object.values(source)
      .filter((item) => item && /^\d+$/.test(String(item.postId)) && !item.participated)
      .filter((item) => {
      if (!luckyNotifyRevealed(item)) return false;
      const winners = luckyNotifyWinners(item);
      if (!winners || !winners.length) return false;
      return Number(item.announced) !== winners.length;
    }).length;
  }

  // 徽标：已开奖、我在名单里，且还没点开看过
  function luckyNotifyWonUnreadCount(source = luckyNotifyRecords()) {
    const ownId = String(currentNodeSeekUserId() || '');
    if (!ownId) return 0;
    return Object.values(source)
      .filter((item) => item && /^\d+$/.test(String(item.postId)))
      .filter((item) => {
      if (!luckyNotifyRevealed(item)) return false;
      if (Number(item.wonSeen)) return false;
      const winners = luckyNotifyWinners(item);
      return Boolean(winners) && winners.some((winner) => String(winner.id) === ownId);
    }).length;
  }

  function luckyNotifyPanel() {
    return document.querySelector('.user-card .user-stat');
  }

  function ensureLuckyNotifyStyles() {
    if (luckyNotifyStylesReady) return;
    luckyNotifyStylesReady = true;
    injectBaseStyles();
    // 通知面板出现在列表页/帖子页，而这些页面不会渲染发帖页的抽奖弹窗，
    // 所以要自己带上弹窗外壳样式（.nsit-lucky-modal/.nsit-lucky-dialog 等）
    injectStyles(`
      /* 站点的 .stat-block / .iconpark-icon / .notify-count 规则都带 data-v 作用域，
         注入的节点匹配不到，所以这里自带一份等价样式。
         行距也要照抄，否则我们的两行会比原生条目挤在一起。 */
      [data-nsit-lucky-notify]{font-size:14px}
      /* 站点的链接色规则也带 data-v 作用域（.user-stat a[data-v-...]{color:#333}），
         我们的锚点匹配不到，会掉到全局的 #555，数字看着就比原生浅 */
      [data-nsit-lucky-notify] a{color:var(--nsit-site-ink)}
      [data-nsit-lucky-notify] a:hover{color:var(--nsit-dim-3)}
      [data-nsit-lucky-notify] .iconpark-icon{width:14px;height:14px;margin-right:3.8px;vertical-align:middle}
      /* 和站点一致：只有有数字时才画成红色胶囊，0 就是普通文字。
         站点规则里没有 line-height，这里也不能加，否则数字基线会偏。 */
      .nsit-lucky-notify-dot.is-hot{display:inline;padding:0 6px;border-radius:6px;font-size:12.6px;vertical-align:middle;background-color:var(--nsit-badge-red);color:#fff}
      .nsit-lucky-dialog{display:flex;flex-direction:column;width:min(560px,100%);min-width:0;max-width:100%;max-height:min(560px,86vh);overflow:hidden;border-radius:12px;background:var(--nsit-surface);color:var(--nsit-ink);font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-shadow:0 20px 48px var(--nsit-shadow-soft-8)}
      .nsit-lucky-close{display:inline-flex;flex:none;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--nsit-dim-2);cursor:pointer}
      .nsit-lucky-close:hover{border-color:var(--nsit-line-strong);background:var(--nsit-surface);color:var(--nsit-ink-soft-2)}
      .nsit-lucky-notify-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:4px 0}
      .nsit-lucky-notify-empty{padding:26px 18px;color:var(--nsit-muted);font-size:13px;text-align:center}
      .nsit-lucky-notify-item{display:flex;align-items:flex-start;gap:10px;padding:11px 18px;border-bottom:1px solid var(--nsit-line-soft)}
      .nsit-lucky-notify-item:last-child{border-bottom:0}
      .nsit-lucky-notify-main{display:grid;gap:3px;min-width:0;flex:1 1 auto}
      .nsit-lucky-notify-title{display:flex;align-items:center;gap:8px;color:var(--nsit-ink);font-size:13px;font-weight:600;line-height:1.5;word-break:break-word}
      .nsit-lucky-notify-title a{min-width:0}
      .nsit-lucky-notify-title a,.nsit-lucky-notify-meta a,.nsit-lucky-notify-winners a{color:var(--nsit-info)}
      .nsit-lucky-notify-title a:hover,.nsit-lucky-notify-meta a:hover{text-decoration:underline}
      .nsit-lucky-notify-meta{color:var(--nsit-muted);font-size:12px;line-height:1.6}
      .nsit-lucky-notify-tag{flex:none;padding:1px 6px;border:1px solid transparent;border-radius:4px;font-size:12px;line-height:18px;white-space:nowrap}
      .nsit-lucky-notify-tag[data-tone="wait"]{border-color:var(--nsit-accent-line);background:var(--nsit-accent-soft-2);color:var(--nsit-accent-ink-5)}
      .nsit-lucky-notify-tag[data-tone="done"]{border-color:var(--nsit-ok-line);background:var(--nsit-ok-soft);color:var(--nsit-ok)}
      .nsit-lucky-notify-tag[data-tone="pending"]{border-color:var(--nsit-danger-line-3);background:var(--nsit-notice-err-bg);color:var(--nsit-danger-ink)}
      .nsit-lucky-announce-button{margin:0 8px 0 0;padding:2px 7px;border:1px solid var(--nsit-accent);border-radius:5px;background:var(--nsit-accent-soft);color:var(--nsit-accent-ink);font:inherit;font-size:12px;line-height:1.4;vertical-align:middle;cursor:pointer}
      .nsit-lucky-announce-button:hover{border-color:var(--nsit-accent-hover);background:var(--nsit-accent);color:var(--nsit-on-accent)}
      .nsit-lucky-announce-button:disabled{cursor:wait;opacity:.55}
      .nsit-lucky-notify-confirm{position:fixed;z-index:100001;inset:0;display:none;align-items:center;justify-content:center;padding:24px;background:var(--nsit-scrim-3)}
      .nsit-lucky-notify-confirm.is-open{display:flex}
      .nsit-lucky-notify-confirm .nsit-lucky-dialog{width:min(400px,100%)}
      .nsit-lucky-notify-confirm-body{padding:16px 18px 20px;color:var(--nsit-ink-soft);font-size:14px;line-height:1.8}
      .nsit-lucky-notify-confirm-body p{margin:0}
      .nsit-lucky-notify-confirm-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid var(--nsit-line);background:var(--nsit-surface)}
      .nsit-lucky-notify-confirm-foot button{margin:0;padding:7px 11px;border:1px solid var(--nsit-line-strong);border-radius:7px;background:var(--nsit-surface);color:var(--nsit-ink-soft-2);font:inherit;font-size:13px;cursor:pointer}
      .nsit-lucky-notify-confirm-foot button:hover{border-color:var(--nsit-fieldline);background:var(--nsit-raised)}
      .nsit-lucky-notify-confirm-foot button.nsit-lucky-danger{border-color:var(--nsit-danger-edge);background:var(--nsit-surface);color:var(--nsit-danger-ink)}
      .nsit-lucky-notify-confirm-foot button.nsit-lucky-danger:hover{border-color:var(--nsit-danger-ink);background:var(--nsit-danger-soft-3)}
      .nsit-lucky-notify-item-actions{display:flex;flex:none;flex-direction:column;align-items:flex-end;gap:5px}
      .nsit-lucky-notify-actions{margin-top:5px}
      .nsit-lucky-notify-actions button{margin:0;padding:3px 8px;border:1px solid var(--nsit-line-strong);border-radius:5px;background:var(--nsit-surface);color:var(--nsit-ink-soft-2);font:inherit;font-size:12px;line-height:1.4;cursor:pointer}
      .nsit-lucky-notify-actions button:hover{border-color:var(--nsit-accent);color:var(--nsit-accent-ink-2)}
      .nsit-lucky-notify-actions button.nsit-lucky-primary{border-color:var(--nsit-accent);background:var(--nsit-accent);color:var(--nsit-on-accent)}
      .nsit-lucky-notify-actions button.nsit-lucky-primary:hover{background:var(--nsit-accent-hover-3);border-color:var(--nsit-accent-hover-3);color:var(--nsit-on-accent)}
      .nsit-lucky-notify-actions button:disabled{cursor:default;opacity:.6}
      .nsit-lucky-notify-item-actions .nsit-lucky-primary{margin:0;padding:3px 8px;border:1px solid var(--nsit-accent);border-radius:5px;background:var(--nsit-accent);color:var(--nsit-on-accent);font:inherit;font-size:12px;line-height:1.4;cursor:pointer}
      .nsit-lucky-notify-item-actions .nsit-lucky-primary:hover{background:var(--nsit-accent-hover-3);border-color:var(--nsit-accent-hover-3);color:var(--nsit-on-accent)}
      .nsit-lucky-notify-delete{margin:0;padding:3px 8px;border:1px solid var(--nsit-danger-line-3);border-radius:5px;background:var(--nsit-notice-err-bg);color:var(--nsit-danger-ink);font:inherit;font-size:12px;line-height:1.4;cursor:pointer}
      .nsit-lucky-notify-delete:hover{border-color:var(--nsit-danger-ink);background:var(--nsit-danger-soft-3);color:var(--nsit-danger-ink)}
      .nsit-lucky-notify-winners{margin:2px 0 0;padding:0;list-style:none;color:var(--nsit-ink-soft-2);font-size:12px}
      .nsit-lucky-notify-winners li{margin:0;padding:0;line-height:1.7}
    `);
  }

  // user-stat 是两列（两个 .stat-block）。一个条目放一列：两列行数才齐，
  // 两个条目正好并排落在末行，左「抽奖」右「中奖」，与原先的上下顺序一致。
  const LUCKY_NOTIFY_ENTRIES = [
    ['own', '抽奖', 'box', 0],
    ['won', '中奖', 'trophy', 1],
  ];

  function renderLuckyNotifyEntries() {
    if (!luckyNotifyTopFrame() || !featureEnabled('luckyNotify')) {
      document.querySelectorAll('[data-nsit-lucky-notify]').forEach((node) => node.remove());
      return;
    }
    const panel = luckyNotifyPanel();
    if (!panel || !currentNodeSeekUserId()) {
      document.querySelectorAll('[data-nsit-lucky-notify]').forEach((node) => node.remove());
      return;
    }
    ensureLuckyNotifyStyles();
    const blocks = Array.from(panel.querySelectorAll('.stat-block'));
    const counts = { own: luckyNotifyPendingAnnounceCount(), won: luckyNotifyWonUnreadCount() };
    LUCKY_NOTIFY_ENTRIES.forEach(([kind, label, icon, column]) => {
      // 追加到对应列末尾：其它脚本已注入的条目位置不受影响
      const host = blocks[column] || blocks[0] || panel;
      let node = document.querySelector(`[data-nsit-lucky-notify="${kind}"]`);
      if (!node) {
        // 和站点原生条目同构：<div><a>图标 文字 数字</a></div>
        const holder = document.createElement('div');
        holder.innerHTML = `<div data-nsit-lucky-notify="${kind}"><a href="javascript:void(0)"><svg class="iconpark-icon" aria-hidden="true"><use href="#${icon}"></use></svg><span>${escapeHtml(label)} </span><span class="nsit-lucky-notify-dot" data-nsit-lucky-notify-count>0</span></a></div>`;
        node = holder.firstElementChild;
      }
      if (node.parentElement !== host) host.append(node);
      const badge = node.querySelector('[data-nsit-lucky-notify-count]');
      const value = String(counts[kind]);
      // 只在真的变化时写 DOM：写 textContent 会造成 childList 变动，
      // 而本函数挂在 MutationObserver 上，无条件写会形成死循环
      if (badge.textContent !== value) badge.textContent = value;
      const hot = counts[kind] > 0;
      if (badge.classList.contains('is-hot') !== hot) badge.classList.toggle('is-hot', hot);
    });
  }

  function luckyNotifyModal(kind) {
    return document.querySelector(`[data-nsit-lucky-notify-modal="${kind}"]`);
  }

  function luckyNotifyItemMarkup(item, kind) {
    const revealed = luckyNotifyRevealed(item);
    const winners = luckyNotifyWinners(item);
    const ownId = String(currentNodeSeekUserId() || '');
    const won = Boolean(winners) && winners.some((winner) => String(winner.id) === ownId);
    const announced = Boolean(winners && winners.length) && Number(item.announced) === winners.length;
    // 「中奖」弹窗是参与者视角，「我发起的抽奖」是发起者视角，标签不能混用
    const tone = !revealed ? 'wait' : kind === 'won' ? 'done' : announced ? 'done' : 'pending';
    const tag = !revealed ? '未开奖' : kind === 'won' ? '已中奖' : announced ? '已公布' : '待公布';
    const postUrl = `https://www.nodeseek.com/post-${item.postId}-1`;
    const list = winners && winners.length && kind === 'own'
      ? `<ul class="nsit-lucky-notify-winners">${winners.map((winner) => `<li><a href="https://www.nodeseek.com/space/${escapeHtml(winner.id)}" target="_blank" rel="noopener noreferrer">${escapeHtml(winner.name || winner.id)}</a>${winner.floor ? ` · ${escapeHtml(String(winner.floor))}楼` : ''}</li>`).join('')}</ul>`
      : '';
    return `<article class="nsit-lucky-notify-item">
      <div class="nsit-lucky-notify-main">
        <div class="nsit-lucky-notify-title">
          <a href="${postUrl}" target="_blank" rel="noopener noreferrer">帖子 ${escapeHtml(item.postId)}</a>
          <span class="nsit-lucky-notify-tag" data-tone="${tone}">${escapeHtml(tag)}</span>
        </div>
        <div class="nsit-lucky-notify-meta">开奖 ${escapeHtml(luckyTimeText(Number(item.time || 0)))} · 奖品 ${Number(item.count) || 1} 个 · ${escapeHtml(luckyNotifyWinnerText(item, kind))}</div>
        <div class="nsit-lucky-notify-meta"><a href="${escapeHtml(luckyNotifyLuckyUrl(item))}" target="_blank" rel="noopener noreferrer">开奖链接</a></div>
        ${list}
      </div>
      <div class="nsit-lucky-notify-item-actions">
        ${kind === 'own' && revealed && winners && winners.length && !announced ? `<button type="button" class="nsit-lucky-primary" data-nsit-lucky-announce-post="${escapeHtml(item.postId)}">${escapeHtml(LUCKY_ANNOUNCE_BUTTON)}</button>` : ''}
        ${revealed ? `<button type="button" class="nsit-lucky-notify-delete" data-nsit-lucky-delete-post="${escapeHtml(item.postId)}" title="删除这条记录">删除</button>` : ''}
      </div>
    </article>`;
  }

  function luckyNotifyWinnerText(item, kind = 'own') {
    if (!luckyNotifyRevealed(item)) return '未开奖';
    const winners = luckyNotifyWinners(item);
    if (!winners) return '正在获取名单';
    if (!winners.length) return '无人中奖';
    if (kind === 'won') return '你中奖了';
    const ownId = String(currentNodeSeekUserId() || '');
    return winners.some((winner) => String(winner.id) === ownId) ? `中奖 ${winners.length} 人（包含你）` : `中奖 ${winners.length} 人`;
  }

  // 「中奖」只列我中了的帖子，「抽奖」列全部我发起或参与过的抽奖
  function luckyNotifyItemsFor(kind) {
    const items = luckyNotifyList();
    // 「我发起的抽奖」只列自己发布的；参与的只在「中奖」里体现
    if (kind !== 'won') return items.filter((item) => !item.participated);
    const ownId = String(currentNodeSeekUserId() || '');
    if (!ownId) return [];
    return items.filter((item) => {
      const winners = luckyNotifyWinners(item);
      return Boolean(winners) && winners.some((winner) => String(winner.id) === ownId);
    });
  }

  function luckyNotifyListMarkup(kind) {
    const items = luckyNotifyItemsFor(kind);
    if (!items.length) {
      return `<p class="nsit-lucky-notify-empty">${kind === 'won' ? '还没有中奖记录。' : '还没有用抽奖配置发起过抽奖。'}</p>`;
    }
    return items.map((item) => luckyNotifyItemMarkup(item, kind)).join('');
  }

  function luckyNotifyDialogMarkup(kind) {
    const title = kind === 'won' ? '中奖记录' : '我发起的抽奖';
    return `<div class="nsit-lucky-modal nsit-lucky-notify-dialog" data-nsit-lucky-notify-modal="${kind}" aria-hidden="true">
      <section class="nsit-lucky-dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <header class="nsit-lucky-head"><div class="nsit-lucky-head-copy"><div class="nsit-lucky-head-title"><h3>${escapeHtml(title)}</h3>${starNoteMarkup()}</div></div><button type="button" class="nsit-lucky-close" data-nsit-lucky-notify-action="close" aria-label="关闭${escapeHtml(title)}"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button></header>
        <div class="nsit-lucky-notify-body" data-nsit-lucky-notify-list></div>
      </section>
    </div>`;
  }

  function openLuckyNotifyModal(kind) {
    ensureLuckyNotifyStyles();
    let modal = luckyNotifyModal(kind);
    if (!modal) {
      const holder = document.createElement('div');
      holder.innerHTML = luckyNotifyDialogMarkup(kind);
      modal = holder.firstElementChild;
      document.body.append(modal);
    }
    modal.querySelector('[data-nsit-lucky-notify-list]').innerHTML = luckyNotifyListMarkup(kind);
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    if (kind === 'won') markLuckyNotifyWonSeen();
  }

  function deleteLuckyNotifyRecord(postId) {
    const id = String(postId || '').trim();
    if (!/^\d+$/.test(id)) return;
    const records = { ...luckyNotifyRecords() };
    // 未开奖的记录不允许删除：开奖结果还没出来，删了就彻底追踪不到了
    if (!records[id] || !luckyNotifyRevealed(records[id])) return;
    delete records[id];
    luckyNotifyWriteRecords(records);
    // 刷新两个弹窗和右侧徽标
    document.querySelectorAll('[data-nsit-lucky-notify-modal]').forEach((modal) => {
      const kind = modal.getAttribute('data-nsit-lucky-notify-modal');
      modal.querySelector('[data-nsit-lucky-notify-list]').innerHTML = luckyNotifyListMarkup(kind);
    });
    renderLuckyNotifyEntries();
  }

  // 「待公布」的帖子删掉就找不回来了（通知入口消失），删除前二次确认；
  // 其他状态的记录直接删，不给用户添麻烦
  function luckyNotifyRecordNeedsConfirm(postId) {
    const record = luckyNotifyRecords()[String(postId || '').trim()];
    if (!record) return false;
    if (!luckyNotifyRevealed(record)) return false;
    const winners = luckyNotifyWinners(record);
    if (!winners || !winners.length) return false;
    return Number(record.announced) !== winners.length;
  }

  function ensureLuckyNotifyConfirm() {
    ensureLuckyNotifyStyles();
    let confirm = document.querySelector('[data-nsit-lucky-notify-confirm]');
    if (confirm) return confirm;
    const holder = document.createElement('div');
    holder.innerHTML = `<div class="nsit-lucky-notify-confirm" data-nsit-lucky-notify-confirm>
      <section class="nsit-lucky-dialog" role="dialog" aria-modal="true" aria-label="确认删除">
        <header class="nsit-lucky-head"><div class="nsit-lucky-head-copy"><div class="nsit-lucky-head-title"><h3>删除这条记录？</h3></div></div><button type="button" class="nsit-lucky-close" data-nsit-lucky-notify-confirm-action="cancel" aria-label="关闭"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button></header>
        <div class="nsit-lucky-notify-confirm-body"><p>这条抽奖还没公布中奖名单，删掉后就没有提醒入口了。确定删除吗？</p></div>
        <footer class="nsit-lucky-notify-confirm-foot"><button type="button" data-nsit-lucky-notify-confirm-action="cancel">取消</button><button type="button" class="nsit-lucky-danger" data-nsit-lucky-notify-confirm-action="confirm">删除</button></footer>
      </section>
    </div>`;
    confirm = holder.firstElementChild;
    document.body.append(confirm);
    return confirm;
  }

  function closeLuckyNotifyConfirm() {
    document.querySelector('[data-nsit-lucky-notify-confirm]')?.classList.remove('is-open');
  }

  function openLuckyNotifyConfirm(postId) {
    const confirm = ensureLuckyNotifyConfirm();
    confirm.dataset.nsitLuckyConfirmPost = String(postId);
    confirm.classList.add('is-open');
  }

  function closeLuckyNotifyModals() {
    document.querySelectorAll('[data-nsit-lucky-notify-modal]').forEach((modal) => {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    });
  }

  function markLuckyNotifyWonSeen() {
    const records = { ...luckyNotifyRecords() };
    let changed = false;
    const ownId = String(currentNodeSeekUserId() || '');
    Object.keys(records).forEach((key) => {
      const item = records[key];
      if (!item || Number(item.wonSeen)) return;
      // 只标记当前名单里确实包含我的记录；旧数据里 wonAt 可能来自上一次检查
      const winners = Array.isArray(item.winners) ? item.winners : [];
      const isWinner = Boolean(ownId) && winners.some((winner) => String(winner?.id) === ownId);
      if (!isWinner) return;
      item.wonSeen = Date.now();
      changed = true;
    });
    if (!changed) return;
    luckyNotifyWriteRecords(records);
    renderLuckyNotifyEntries();
  }

  // 借 NS 自己的开奖页面取名单：同源 iframe，读完即删，不复刻抽奖算法
  function luckyNotifyReadWinners(item, timeout = 15000) {
    return new Promise((resolve) => {
      const frame = document.createElement('iframe');
      // 必须真正移出布局并禁止聚焦，不能只用 visibility:hidden：iframe 加载时
      // 会把编辑器里的焦点抢走一次。
      frame.style.cssText = 'display:none';
      frame.tabIndex = -1;
      frame.setAttribute('inert', '');
      frame.setAttribute('aria-hidden', 'true');
      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        clearInterval(timer);
        clearTimeout(kill);
        frame.remove();
        resolve(value);
      };
      const read = () => {
        let doc = null;
        try { doc = frame.contentDocument; } catch (_) { return null; }
        if (!doc || !doc.body) return null;
        const rows = Array.from(doc.querySelectorAll('.rank-row'));
        if (rows.length) {
          return rows.map((row) => {
            const link = row.querySelector('.member-name a[href^="/space/"]');
            const id = String(link?.getAttribute('href') || '').match(/^\/space\/(\d+)/)?.[1] || '';
            const floor = String(row.querySelector('.coins')?.textContent || '').match(/(\d+)/)?.[1] || '';
            return { id, name: (link?.textContent || '').trim(), floor };
          }).filter((winner) => winner.id);
        }
        // 页面已渲染完但没有行：这帖确实没有合格中奖者
        return doc.body.innerText.includes('中奖名单') ? [] : null;
      };
      const timer = setInterval(() => {
        const winners = read();
        if (winners) finish(winners);
      }, 300);
      const kill = setTimeout(() => finish(null), timeout);
      frame.src = luckyNotifyLuckyUrl(item);
      (document.body || document.documentElement).append(frame);
    });
  }

  // 只看楼主楼层（#0）的正文里有没有 @ 全部中奖人。
  // 不能扫整页 HTML：评论区和页脚也会出现 @名字，会误判成已公布。
  function luckyNotifyAnnounced(postHtml, winners) {
    const html = String(postHtml || '');
    if (!html || !winners.length) return false;
    let text = '';
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const floor = doc.querySelector('.content-item[id="0"] .post-content')
        || doc.querySelector('.content-item[id="0"]');
      text = floor?.textContent || '';
    } catch (_) {
      return false;
    }
    if (!text) return false;
    return winners.every((winner) => winner.name && text.includes(`@${winner.name}`));
  }

  async function luckyNotifyFetchPostHtml(postId) {
    try {
      const response = await fetch(`/post-${postId}-1`, { credentials: 'same-origin' });
      if (!response.ok) return null;
      return await response.text();
    } catch (_) {
      return null;
    }
  }

  async function luckyNotifyCheckItem(item) {
    const winners = await luckyNotifyReadWinners(item);
    if (!winners) return false;
    const records = { ...luckyNotifyRecords() };
    const current = records[String(item.postId)];
    if (!current) return false;
    current.winners = winners;
    current.checkedAt = Date.now();
    const ownId = String(currentNodeSeekUserId() || '');
    const wonNow = Boolean(ownId) && winners.some((winner) => String(winner.id) === ownId);
    current.wonAt = wonNow ? Number(current.wonAt) || Date.now() : 0;
    // 名单里没有我时才清已读：有我时保留，否则复查会反复清掉 unread 状态
    if (!wonNow) current.wonSeen = 0;
    // 已开奖的帖子查一次正文，判断有没有 @ 全部中奖人。
    // 拉不到正文时保留原状态：网络失败不等于楼主没公布。
    if (winners.length) {
      const html = await luckyNotifyFetchPostHtml(current.postId);
      if (html) current.announced = luckyNotifyAnnounced(html, winners) ? winners.length : 0;
    }
    // 参与别人的抽奖且没中奖 → 记录没有用了，直接清掉。
    // 它是"点了评论就记"的推测数据，用户看不到，留着只会占地方。
    // （名单为空说明这帖无人中奖，同样清理）
    if (current.participated && !wonNow) {
      delete records[String(current.postId)];
    }
    luckyNotifyWriteRecords(records);
    return true;
  }

  async function runLuckyNotifyChecks() {
    if (luckyNotifyChecking) return;
    // 里层 iframe（lucky 页）不参与检查，否则会无限套娃
    if (!luckyNotifyTopFrame()) return;
    const due = luckyNotifyList().filter((item) => {
      if (!luckyNotifyRevealed(item)) return false;
      // 拿到名单后每小时复查一次，捕捉楼主后来才 @ 中奖人的情况
      return Date.now() - Number(item.checkedAt || 0) >= LUCKY_NOTIFY_RECHECK_MS;
    });
    if (!due.length) return;
    luckyNotifyChecking = true;
    try {
      for (const item of due) {
        await luckyNotifyCheckItem(item);
        renderLuckyNotifyEntries();
      }
    } finally {
      luckyNotifyChecking = false;
      renderLuckyNotifyEntries();
    }
  }

  function installLuckyNotifyRuntime() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    if (pageWindow[LUCKY_NOTIFY_RUNTIME_KEY]) return;
    if (!luckyNotifyTopFrame()) return;
    pageWindow[LUCKY_NOTIFY_RUNTIME_KEY] = true;
    document.addEventListener('click', (event) => {
      // 确认弹窗里的按钮
      const confirmAction = event.target.closest('[data-nsit-lucky-notify-confirm-action]')?.dataset.nsitLuckyNotifyConfirmAction;
      if (confirmAction) {
        event.preventDefault();
        event.stopPropagation();
        const confirm = document.querySelector('[data-nsit-lucky-notify-confirm]');
        const postId = confirm?.dataset.nsitLuckyConfirmPost || '';
        closeLuckyNotifyConfirm();
        if (confirmAction === 'confirm' && postId) deleteLuckyNotifyRecord(postId);
        return;
      }
      if (event.target.matches('[data-nsit-lucky-notify-confirm]')) {
        closeLuckyNotifyConfirm();
        return;
      }
      const deleteButton = event.target.closest('[data-nsit-lucky-delete-post]');
      if (deleteButton) {
        event.preventDefault();
        event.stopPropagation();
        const postId = deleteButton.getAttribute('data-nsit-lucky-delete-post');
        // 「待公布」删掉就没有提醒入口了，先二次确认
        if (luckyNotifyRecordNeedsConfirm(postId)) openLuckyNotifyConfirm(postId);
        else deleteLuckyNotifyRecord(postId);
        return;
      }
      if (event.target.closest('[data-nsit-lucky-notify-action="close"]')) {
        closeLuckyNotifyModals();
        return;
      }
      const entry = event.target.closest('[data-nsit-lucky-notify]');
      if (entry) {
        event.preventDefault();
        const kind = entry.getAttribute('data-nsit-lucky-notify');
        if (luckyNotifyModal(kind)?.classList.contains('is-open')) closeLuckyNotifyModals();
        else openLuckyNotifyModal(kind);
        return;
      }
      if (event.target.matches('[data-nsit-lucky-notify-modal]')) closeLuckyNotifyModals();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && document.querySelector('[data-nsit-lucky-notify-confirm].is-open')) { closeLuckyNotifyConfirm(); return; }
      if (event.key === 'Escape' && document.querySelector('[data-nsit-lucky-notify-modal].is-open')) closeLuckyNotifyModals();
    });
    // 开奖时间可能在这之后才到，到点了自动复查一次
    setInterval(() => runLuckyNotifyChecks(), LUCKY_NOTIFY_RECHECK_MS);
  }

  /* 开奖公告 ---------------------------------------------------------------
   * 把标题改成【已开奖】并把中奖名单回填到正文，走和「交易状态」「抽奖回写」
   * 一样的静默编辑：借楼主的编辑入口，隐藏浮层再提交。
   * 公告文案沿用 NS 自己的「生成@消息」格式。
   * ------------------------------------------------------------------------- */

  // 标题里写的标记
  const LUCKY_ANNOUNCE_STATUS = '已开奖';
  // 按钮上的文案（动作，不是状态）
  const LUCKY_ANNOUNCE_BUTTON = '公布中奖名单';
  const LUCKY_ANNOUNCE_KEY = 'nsit-lucky-announce-v1';
  const LUCKY_ANNOUNCE_RUNTIME_KEY = '__nodeSeekIssueTemplatesLuckyAnnounce__';

  let luckyAnnounceRunning = false;

  // 沿用 NS 抽奖页的格式：@名字 [#楼层](/post-xxx-N#楼层)
  function luckyNotifyMentionMarkdown(item, winner) {
    const floor = Number(winner.floor);
    if (!Number.isInteger(floor) || floor < 0) return `@${winner.name}`;
    const page = floor <= 10 ? 1 : Math.floor((floor - 1) / 10) + 1;
    return `@${winner.name} [#${floor}](https://www.nodeseek.com/post-${item.postId}-${page}#${floor})`;
  }

  function luckyAnnounceBlock(item, winners) {
    const mentions = winners.map((winner) => luckyNotifyMentionMarkdown(item, winner)).join(' ');
    return `${mentions} 恭喜中奖🎁`;
  }

  function luckyAnnounceTitle(title) {
    const base = String(title || '').trim()
      .replace(/^[【\[]\s*(?:已开奖|开奖)\s*[】\]]\s*/, '')
      .trim();
    return `【${LUCKY_ANNOUNCE_STATUS}】${base ? ` ${base}` : ''}`;
  }

  function luckyAnnounceTargetTitle() {
    const element = document.querySelector('.post-title');
    return element?.textContent?.trim() || document.title.replace(/\s*[-–]\s*NodeSeek\s*$/i, '').trim();
  }

  // 两次静默编辑开销不小，用一次性记录把结果回传给渲染层
  function luckyAnnounceWriteRecord(payload) {
    try { sessionStorage.setItem(LUCKY_ANNOUNCE_KEY, JSON.stringify(payload)); } catch (_) { /* 存储不可用时忽略 */ }
  }

  function luckyAnnounceReadRecord() {
    try {
      const raw = sessionStorage.getItem(LUCKY_ANNOUNCE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function luckyAnnounceClearRecord() {
    try { sessionStorage.removeItem(LUCKY_ANNOUNCE_KEY); } catch (_) { /* 存储不可用时忽略 */ }
  }

  // 借楼主的「编辑」入口做一次静默提交；title/insert 二选一
  // 通过编辑接口一次性改标题和正文；返回是否真的提交了
  async function luckyAnnounceEdit({ title = '', append = '' } = {}) {
    const postId = currentPostId();
    if (!postId) throw new Error('未找到帖子 ID');
    const fromConfig = luckyPostMarkdownFromConfig(postId);
    const current = fromConfig || luckyFirstFloor()?.querySelector('.post-content')?.textContent || '';
    if (!current) throw new Error('没有取到正文内容');
    const content = append ? luckyInsertContent(current, append, 'end') : current;
    await luckyEditPostViaApi({ postId, title, content });
    return true;
  }

  async function runLuckyAnnounce(item, winners) {
    if (luckyAnnounceRunning) return;
    if (!winners || !winners.length) return;
    luckyAnnounceRunning = true;
    const postId = String(item.postId);
    try {
      const currentTitle = luckyAnnounceTargetTitle();
      const nextTitle = luckyAnnounceTitle(currentTitle);
      const block = luckyAnnounceBlock(item, winners);
      const html = await luckyNotifyFetchPostHtml(postId);
      const already = html && luckyNotifyAnnounced(html, winners);
      // NS 的 edit-discussion 一次提交同时带上 title + content，
      // 所以标题和正文必须一次改完：提交成功后 NS 会 location.reload()，
      // 拆成两次的话第二次编辑会被页面重载打断、永远执行不到。
      const needTitle = nextTitle !== currentTitle;
      const didEdit = needTitle || !already;
      if (didEdit) {
        await luckyAnnounceEdit({ title: needTitle ? nextTitle : '', append: already ? '' : block });
      }
      // 同步本地状态：右侧「抽奖」徽标要立刻清零，弹窗按钮也要变成已完成
      const records = { ...luckyNotifyRecords() };
      const current = records[postId];
      if (current) {
        current.announced = winners.length;
        current.checkedAt = Date.now();
        luckyNotifyWriteRecords(records);
      }
      luckyAnnounceWriteRecord({ postId, at: Date.now(), ok: true });
      // 只有真的改过才刷新：否则「已公布」时每次进页面都会重载一次
      if (didEdit) luckyRefreshPostView();
      return true;
    } catch (error) {
      console.warn('[NSIT] 开奖公告失败', error);
      const message = String(error?.message || error);
      luckyAnnounceWriteRecord({ postId, at: Date.now(), ok: false, message });
      showLuckyNotice('开奖公告没有完成，请稍后重试；也可以打开帖子手动编辑标题和正文。', { sticky: true, tone: 'error' });
      return false;
    } finally {
      luckyAnnounceRunning = false;
    }
  }

  // 按钮的有无只看帖子本身，不看本地记录：
  // ① 当前页是抽奖贴（#0 楼有开奖链接）② 楼主是当前用户 ③ 还没公布名单
  function luckyAnnounceContext() {
    const postId = currentPostId();
    if (!postId) return null;
    // 编辑弹窗打开时不显示
    if (document.querySelector('#mde-title')) return null;
    const firstFloor = luckyFirstFloor();
    if (!firstFloor) return null;
    // 只认楼主楼层，避免在别人帖子里误伤
    const ownId = String(currentNodeSeekUserId() || '');
    const authorHref = firstFloor.querySelector('a[href^="/space/"]')?.getAttribute('href') || '';
    const authorId = authorHref.match(/^\/space\/(\d+)/)?.[1] || '';
    if (!ownId || authorId !== ownId) return null;
    // 帖子里必须有指向本贴的开奖链接
    const parsed = luckyCurrentDraw();
    if (!parsed || parsed.postId !== postId) return null;
    // 还没到开奖时间：没有名单可公布，不显示按钮
    if (!luckyNotifyRevealed(parsed)) return null;
    // 标题已经标记过【已开奖】→ 视为已公布
    if (/[【\[]\s*(?:已开奖|开奖)\s*[】\]]/.test(luckyAnnounceTargetTitle())) return null;
    // 本地已记录且正文已 @ 全部中奖人 → 已公布
    const record = luckyNotifyRecords()[postId];
    const winners = luckyNotifyWinners(record);
    if (winners && winners.length && Number(record.announced) === winners.length) return null;
    return { postId, record, winners, parsed, firstFloor };
  }

  // 拿中奖名单：本地有就用本地的，没有就现拉（首次点击时）
  async function resolveLuckyAnnounceWinners(context) {
    const cached = luckyNotifyWinners(context.record);
    if (cached && cached.length) return cached;
    const source = { ...(context.record || context.parsed) };
    if (!Number(source.time)) return null;
    return luckyNotifyReadWinners({ ...source, postId: context.postId });
  }

  function renderLuckyAnnounceButton() {
    if (!luckyNotifyTopFrame()) return;
    const existing = document.querySelector('[data-nsit-lucky-announce]');
    const context = featureEnabled('luckyNotify') ? luckyAnnounceContext() : null;
    if (!context) {
      existing?.remove();
      return;
    }
    const floorLink = context.firstFloor.querySelector('.floor-link[href="#0"]');
    if (!floorLink) return;
    if (existing?.nextElementSibling === floorLink) return;
    existing?.remove();
    ensureLuckyNotifyStyles();
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'nsit-lucky-announce-button';
    button.setAttribute('data-nsit-lucky-announce', '');
    button.textContent = LUCKY_ANNOUNCE_BUTTON;
    button.title = `把标题改成【${LUCKY_ANNOUNCE_STATUS}】并把中奖名单写进正文`;
    floorLink.before(button);
  }

  // 从弹窗跨页面跳过来：URL 带 nsit-lucky-announce=1，落地后自动执行
  function runLuckyAnnounceFromUrl() {
    if (luckyAnnounceRunning) return;
    const params = new URLSearchParams(location.search);
    if (params.get('nsit-lucky-announce') !== '1') return;
    const postId = currentPostId();
    if (!postId) return;
    const record = luckyNotifyRecords()[postId];
    const winners = luckyNotifyWinners(record);
    if (!record || !winners || !winners.length) return;
    // 先把标记从 URL 清掉再执行：成功后 runLuckyAnnounce 会 location.reload()，
    // 若标记还在，重载后会再次触发，形成循环
    params.delete('nsit-lucky-announce');
    const rest = params.toString();
    try {
      history.replaceState(null, '', rest ? `${location.pathname}?${rest}${location.hash}` : `${location.pathname}${location.hash}`);
    } catch (_) { /* 测试环境不支持时忽略 */ }
    // 楼层可能稍后才渲染出来，等一下再执行
    waitForElement(luckyFirstFloor, 8000).then((firstFloor) => {
      if (!firstFloor) {
        showLuckyNotice('页面还没加载完成，开奖公告没有执行；请刷新后重试。', { sticky: true, tone: 'error' });
        return;
      }
      return runLuckyAnnounce(record, winners);
    });
  }

  function installLuckyAnnounceRuntime() {
    const pageWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    if (pageWindow[LUCKY_ANNOUNCE_RUNTIME_KEY]) return;
    pageWindow[LUCKY_ANNOUNCE_RUNTIME_KEY] = true;
    document.addEventListener('click', (event) => {
      const modalButton = event.target.closest('[data-nsit-lucky-announce-post]');
      if (modalButton) {
        event.preventDefault();
        event.stopPropagation();
        if (modalButton.disabled) return;
        const postId = modalButton.getAttribute('data-nsit-lucky-announce-post');
        const record = luckyNotifyRecords()[postId];
        const winners = luckyNotifyWinners(record);
        if (!record || !winners || !winners.length) return;
        // 静默编辑依赖当前页面里的楼主编辑入口；跨页面时先带标记跳过去，落地后自动执行
        if (String(record.postId) !== currentPostId()) {
          const target = new URL(`/post-${record.postId}-1`, location.origin);
          target.searchParams.set('nsit-lucky-announce', '1');
          location.assign(target);
          return;
        }
        modalButton.disabled = true;
        const label = modalButton.textContent;
        modalButton.textContent = '处理中…';
        runLuckyAnnounce(record, winners).then((ok) => {
          modalButton.textContent = ok ? '已公布' : label;
          if (!ok) modalButton.disabled = false;
          if (ok) {
            const modal = luckyNotifyModal('own');
            if (modal) modal.querySelector('[data-nsit-lucky-notify-list]').innerHTML = luckyNotifyListMarkup('own');
          }
          renderLuckyNotifyEntries();
        });
        return;
      }
      const button = event.target.closest('[data-nsit-lucky-announce]');
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      if (button.dataset.nsitLuckyBusy) return;
      const context = luckyAnnounceContext();
      if (!context) return;
      button.dataset.nsitLuckyBusy = '1';
      button.textContent = '处理中…';
      resolveLuckyAnnounceWinners(context).then((winners) => {
        if (!winners || !winners.length) {
          delete button.dataset.nsitLuckyBusy;
          button.textContent = LUCKY_ANNOUNCE_BUTTON;
          showLuckyNotice('还没拿到中奖名单，请确认已到开奖时间后重试。', { sticky: true, tone: 'error' });
          return null;
        }
        return runLuckyAnnounce({ ...(context.record || context.parsed), postId: context.postId }, winners);
      }).then((ok) => {
        if (ok === null) return;
        delete button.dataset.nsitLuckyBusy;
        renderLuckyNotifyEntries();
        if (ok) renderLuckyAnnounceButton();
        else button.textContent = LUCKY_ANNOUNCE_BUTTON;
      });
    });
  }

function replyEditor() {
    const replyCodeMirror = Array.from(document.querySelectorAll('.CodeMirror')).find((element) => !element.closest(`#${APP_ID}`) && !element.closest('#editor-body'));
    if (replyCodeMirror) return replyCodeMirror;
    return Array.from(document.querySelectorAll('textarea')).find((element) => !element.closest(`#${APP_ID}`) && element.closest('[class*="reply"], [class*="comment"]')) || null;
  }

  const POPUP_SELECTOR = '.nsit-modal, .nsit-buy-modal, .nsit-calc-modal, .nsit-catalog-modal, .nsit-registered-machine-configs-modal, .nsit-personalization-modal, .nsit-buy-personalization-modal';

  // 点空白处/其它控件时收起下拉与浮层。原本挂在 document 的 click 上；私信页因下面
  // 会在 #nsit-app 边界截断冒泡，弹窗内的事件到不了 document，所以抽出来给两处复用。
  function closeTransientOverlays(app, target) {
    app.querySelectorAll('.nsit-picker.is-open').forEach((picker) => {
      if (!picker.contains(target)) setPickerOpen(picker, false);
    });
    if (!app.querySelector('.nsit-model-suggest')?.contains(target)) closeModelSuggestions(app);
    if (!app.querySelector('.nsit-buy-model-suggest')?.contains(target)) closeBuyModelSuggestions(app);
    if (!app.querySelector('.nsit-traffic-field')?.contains(target)) {
      const popover = app.querySelector('[data-nsit-traffic-usage-popover]');
      if (popover) popover.hidden = true;
    }
  }

  // 私信页会把整个 #nsit-app（触发按钮 + 全部弹窗）挂进站点的 .mde-toolbar 里。
  // 这类工具栏为了「点工具按钮不丢光标」，会在 mousedown 等事件上把焦点抢回原生
  // 编辑器；弹窗是工具栏的后代，于是在弹窗输入框上点击也会被抢走焦点，没法编辑。
  // 这里在「脚本 UI / 站点编辑器」的边界上截断冒泡：监听在脚本自身所有委托处理器
  // 之后注册（同一元素同一阶段按注册顺序触发），所以脚本自己的交互照常先跑，只有
  // 继续冒泡到站点工具栏（及更上层）的部分被拦下，弹窗内即可正常聚焦。
  function isolateSiteEditorHandlers(app) {
    ['mousedown', 'pointerdown', 'touchstart', 'mouseup', 'click', 'dblclick', 'keydown', 'keyup'].forEach((type) => {
      app.addEventListener(type, (event) => {
        if (!(event.target instanceof Element) || !event.target.closest(POPUP_SELECTOR)) return;
        // 弹窗内的事件原本会在 document 上触发「收起下拉/浮层」，截断冒泡后到不了，这里补上
        if (type === 'click') closeTransientOverlays(app, event.target);
        event.stopPropagation();
      });
    });
  }

  function initialize() {
    const existingApps = document.querySelectorAll(`#${APP_ID}`);
    const currentApp = Array.from(existingApps).find((element) => element.dataset.nsitVersion === VERSION);
    if (currentApp) return;
    existingApps.forEach((element) => element.remove());
    const title = document.querySelector('#mde-title');
    const editor = document.querySelector('#editor-body') || replyEditor();
    if (!editor) return;
    const isReply = !title;
    const privateMessageToolbar = editor.closest('.message-input')
      ? editor.closest('#code-mirror-editor')?.closest('.cm-wrapper')?.previousElementSibling
      : null;
    const insidePrivateMessageToolbar = Boolean(privateMessageToolbar?.matches('.mde-toolbar'));
    const app = createApp({ replyMode: isReply, adminCall: isReply && !insidePrivateMessageToolbar });
    app._nsitEditor = editor;
    const closeButton = app.querySelector('.nsit-shell [data-action="close"]');
    if (closeButton) closeButton.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';
    if (insidePrivateMessageToolbar) privateMessageToolbar.append(app);
    else {
      const hint = document.querySelector('#editor-body .window_header a[href*="runoob.com/markdown"]');
      if (hint?.parentElement) hint.parentElement.prepend(app);
      else if (isReply) (editor.closest('form, [class*="reply-editor"], [class*="comment-editor"]') || editor).before(app);
      else title.before(app);
    }
    restoreDraft(app);
    restoreCardToggle(app);
    restoreBuyDraft(app);
    applyPersonalSettings(app);
    syncPriceFields(app);
    initializeMachines(app);
    refreshTitle(app);
    refreshCard(app);
    refreshPricePreview(app);
    refreshRemainingTrafficValidity(app);
    loadRate(app);
    app.addEventListener('input', (event) => {
      if (event.target.closest('.nsit-calc-modal')) {
        if (event.target.matches('[data-nsit-calc-amount]')) {
          const index = calcAmountInputs(app).indexOf(event.target);
          if (index >= 0) app._nsitCalcBase = index;
        }
        markCalcPaybackTouched(app, event.target);
        refreshCalc(app);
        return;
      }
      if (event.target.matches('[data-nsit-buy-catalog-search]')) {
        scheduleBuyMachineCatalogSearch(app);
        return;
      }
      if (event.target.closest('#nsit-buy-form')) {
        event.target.setCustomValidity?.('');
        const picker = event.target.matches('[data-nsit-picker-input="true"]') ? event.target.closest('.nsit-picker') : null;
        if (picker) {
          app.querySelectorAll('.nsit-picker.is-open').forEach((item) => { if (item !== picker) setPickerOpen(item, false); });
          filterPicker(picker); setPickerOpen(picker, true); refreshVendorPicker(picker);
        }
        if (event.target.matches('[name^="buyPriceValue-"]')) normalizeBuyPriceInput(event.target);
        if (event.target.name === 'buyModel') searchBuyModelSuggestions(app);
        syncBuyPriceInputs(app); refreshBuyTitle(app); saveBuyDraft(app);
        return;
      }
      if (event.target.matches('[data-nsit-inline-catalog-search]')) {
        scheduleInlineMachineCatalogSearch(app);
        return;
      }
      if (event.target.matches('[data-nsit-traffic-used], [data-nsit-traffic-used-slider]')) {
        if (event.target.matches('[data-nsit-traffic-used]')) {
          const [integer, decimals = ''] = event.target.value.split('.');
          if (decimals.length > 2) event.target.value = `${integer}.${decimals.slice(0, 2)}`;
        }
        setTrafficUsage(app, event.target.value);
        saveDraft(app); saveActiveMachine(app); renderMachineTabs(app);
        return;
      }
      const picker = event.target.matches('[data-nsit-picker-input="true"]') ? event.target.closest('.nsit-picker') : null;
      if (picker) {
        app.querySelectorAll('.nsit-picker.is-open').forEach((item) => {
          if (item !== picker) setPickerOpen(item, false);
        });
        filterPicker(picker);
        setPickerOpen(picker, true);
        refreshVendorPicker(picker);
      }
      if (event.target.name === 'askingPrice' || event.target.name === 'askingPremium') syncPriceFields(app);
      if (event.target.name !== 'postTitle') refreshTitle(app);
      refreshCard(app); refreshPricePreview(app); refreshRemainingTrafficValidity(app); saveDraft(app);
      saveActiveMachine(app); renderMachineTabs(app);
      if (event.target.name === 'vendor' || event.target.name === 'model') {
        searchModelSuggestions(app);
        syncInlineMachineCatalogState(app);
      }
      if (event.target.name === 'currency') loadRate(app);
    });
    app.addEventListener('focusin', (event) => {
      if (event.target.matches('[name="buyPriceMode"]') && !event.target.checked) {
        event.target.checked = true;
        app.querySelectorAll('[name^="buyPriceValue-"]').forEach((input) => { if (input.name !== `buyPriceValue-${event.target.value}`) input.value = ''; });
        syncBuyPriceInputs(app); refreshBuyTitle(app); saveBuyDraft(app);
        focusBuyPriceValue(app, event.target.value);
      }
      if (event.target.matches('input[type="date"]') && typeof event.target.showPicker === 'function') {
        try { event.target.showPicker(); } catch (_) { /* 已由浏览器打开或当前环境不允许 */ }
      }
      const picker = event.target.matches('[data-nsit-picker-input="true"]') ? event.target.closest('.nsit-picker') : null;
      app.querySelectorAll('.nsit-picker.is-open').forEach((item) => {
        if (item !== picker) setPickerOpen(item, false);
      });
      if (picker) {
        showAllPickerOptions(picker);
        setPickerOpen(picker, true);
      }
    });
    app.addEventListener('click', (event) => {
      const date = event.target.matches('input[type="date"]') ? event.target : null;
      if (date && typeof date.showPicker === 'function') {
        try { date.showPicker(); } catch (_) { /* 已由浏览器打开或当前环境不允许 */ }
      }
    });
    app.addEventListener('change', (event) => {
      if (event.target.closest('.nsit-calc-modal')) {
        markCalcPaybackTouched(app, event.target);
        refreshCalc(app);
        return;
      }
      if (event.target.closest('#nsit-buy-form')) {
        const tag = event.target.matches('[name="buyTags"]') ? event.target : null;
        if (tag?.checked) app.querySelectorAll(`[name="buyTags"][data-buy-tag-group="${tag.dataset.buyTagGroup}"]`).forEach((input) => { if (input !== tag) input.checked = false; });
        if (event.target.matches('[name="buyPriceMode"]')) app.querySelectorAll('[name^="buyPriceValue-"]').forEach((input) => { if (input.name !== `buyPriceValue-${event.target.value}`) input.value = ''; });
        if (event.target.name === 'buyVendor') refreshVendorPicker(event.target.closest('.nsit-vendor-picker'));
        syncBuyPriceInputs(app); refreshBuyTitle(app); saveBuyDraft(app);
        if (event.target.matches('[name="buyPriceMode"]')) focusBuyPriceValue(app, event.target.value);
        return;
      }
      const presetTag = event.target.matches('[name="buyPresetTags"]') ? event.target : null;
      if (presetTag?.checked) app.querySelectorAll(`[name="buyPresetTags"][data-buy-preset-tag-group="${presetTag.dataset.buyPresetTagGroup}"]`).forEach((input) => { if (input !== presetTag) input.checked = false; });
      if (event.target.matches('[data-nsit-custom-value-card-background]')) {
        const form = event.target.closest('[data-nsit-personalization-form]');
        const file = event.target.files?.[0];
        if (!form || !file) return;
        compressValueCardBackground(file).then((dataUrl) => {
          form.dataset.nsitCustomValueCardBackground = dataUrl;
          const preview = form.querySelector('.nsit-value-card-style input[value="custom"] + .nsit-value-card-style-preview');
          if (preview) preview.innerHTML = `<img src="${dataUrl}" alt="自定义背景主题预览"><strong>自定义背景</strong>`;
          form.querySelector('[name="valueCardStyle"][value="custom"]')?.click();
        }).catch((error) => setStatus(app, error.message));
        return;
      }
      if (['renewalAmount', 'askingPrice', 'askingPremium'].includes(event.target.name)) {
        const amount = formatAmount(event.target.value);
        if (amount) event.target.value = amount;
      }
      if (event.target.matches('[name="generateCard"]')) {
        try { localStorage.setItem(CARD_TOGGLE_KEY, String(event.target.checked)); } catch (_) { /* 存储不可用时忽略 */ }
      }
      const tag = event.target.matches('[name="transferTags"], [name="presetTags"]') ? event.target : null;
      if (tag?.checked && ['transfer', 'broker', 'push', 'payment'].includes(tag.dataset.tagGroup)) {
        app.querySelectorAll(`[name="${tag.name}"][data-tag-group="${tag.dataset.tagGroup}"]`).forEach((input) => {
          if (input !== tag) input.checked = false;
        });
      }
      refreshTitle(app); refreshCard(app); refreshPricePreview(app); refreshRemainingTrafficValidity(app); saveDraft(app);
      saveActiveMachine(app); renderMachineTabs(app);
      if (event.target.name === 'currency') loadRate(app);
    });
    app.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target.matches('[data-nsit-custom-tag-input]')) {
        event.preventDefault();
        event.target.closest('[data-nsit-personalization-form]')?.querySelector('[data-action="add-custom-tag"]')?.click();
        return;
      }
      if (event.key === 'Enter' && event.target.matches('[data-nsit-buy-custom-tag-input]')) {
        event.preventDefault();
        event.target.closest('[data-nsit-buy-personalization-form]')?.querySelector('[data-action="add-buy-custom-tag"]')?.click();
        return;
      }
      const picker = event.target.matches('[data-nsit-picker-input="true"]') ? event.target.closest('.nsit-picker') : null;
      if (!picker) return;
      const options = pickerOptions(picker);
      const active = picker.querySelector('.is-active');
      const currentIndex = options.indexOf(active);
      if (event.key === 'Escape') {
        setPickerOpen(picker, false);
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!picker.classList.contains('is-open')) setPickerOpen(picker, true);
        if (!options.length) return;
        const nextIndex = event.key === 'ArrowDown' ? Math.min(currentIndex + 1, options.length - 1) : Math.max(currentIndex - 1, 0);
        if (active) active.classList.remove('is-active');
        options[nextIndex].classList.add('is-active');
        options[nextIndex].scrollIntoView({ block: 'nearest' });
      }
      if (event.key.length === 1 && !picker.classList.contains('is-open')) {
        setPickerOpen(picker, true);
      }
      if (event.key === 'Enter' && picker.classList.contains('is-open')) {
        event.preventDefault();
        choosePickerOption(picker, active?.dataset.value || event.target.value);
      }
    });
    app.addEventListener('pointerdown', (event) => {
      const pickerInput = event.target.matches('[data-nsit-picker-input="true"]') ? event.target : null;
      if (pickerInput) {
        const picker = pickerInput.closest('.nsit-picker');
        app.querySelectorAll('.nsit-picker.is-open').forEach((item) => {
          if (item !== picker) setPickerOpen(item, false);
        });
        showAllPickerOptions(picker);
        setPickerOpen(picker, true);
        return;
      }
      const pickerOption = event.target.closest('.nsit-picker-menu [data-nsit-picker-option]');
      if (!pickerOption) return;
      event.preventDefault();
      event.stopPropagation();
      choosePickerOption(pickerOption.closest('.nsit-picker'), pickerOption.dataset.value);
    }, true);
    app.addEventListener('click', async (event) => {
      const buyCatalogResultIndex = event.target.closest('[data-nsit-buy-catalog-result]')?.dataset.nsitBuyCatalogResult;
      if (buyCatalogResultIndex !== undefined) {
        const record = app._nsitBuyCatalogResults?.[Number(buyCatalogResultIndex)];
        if (record) applyBuyMachineCatalogRecord(app, record);
        return;
      }
      const pickerOption = event.target.closest('.nsit-picker-menu [data-nsit-picker-option]');
      if (pickerOption) {
        return;
      }
      const modelSuggestionIndex = event.target.closest('[data-nsit-model-suggestion]')?.dataset.nsitModelSuggestion;
      if (modelSuggestionIndex !== undefined) {
        const record = app._nsitModelSuggestions?.[Number(modelSuggestionIndex)];
        if (record) applyModelSuggestion(app, record);
        return;
      }
      const buyModelSuggestionIndex = event.target.closest('[data-nsit-buy-model-suggestion]')?.dataset.nsitBuyModelSuggestion;
      if (buyModelSuggestionIndex !== undefined) {
        const record = app._nsitBuyModelSuggestions?.[Number(buyModelSuggestionIndex)];
        if (record) applyBuyModelSuggestion(app, record);
        return;
      }
      const inlineCatalogResultIndex = event.target.closest('[data-nsit-inline-catalog-result]')?.dataset.nsitInlineCatalogResult;
      if (inlineCatalogResultIndex !== undefined) {
        const record = app._nsitInlineCatalogResults?.[Number(inlineCatalogResultIndex)];
        if (record) applyInlineMachineCatalogRecord(app, record);
        return;
      }
      const pickerInput = event.target.matches('[data-nsit-picker-input="true"]') ? event.target : null;
      if (pickerInput) {
        const picker = pickerInput.closest('.nsit-picker');
        if (!picker.classList.contains('is-open')) {
          app.querySelectorAll('.nsit-picker.is-open').forEach((item) => {
            if (item !== picker) setPickerOpen(item, false);
          });
          showAllPickerOptions(picker);
          setPickerOpen(picker, true);
        }
        return;
      }
      const pickerToggle = event.target.closest('.nsit-picker-toggle');
      if (pickerToggle) {
        const picker = pickerToggle.closest('.nsit-picker');
        app.querySelectorAll('.nsit-picker.is-open').forEach((item) => {
          if (item !== picker) setPickerOpen(item, false);
        });
        showAllPickerOptions(picker);
        setPickerOpen(picker, !picker.classList.contains('is-open'));
        picker.querySelector('input').focus();
        return;
      }
      const action = event.target.closest('button')?.dataset.action;
      const machineIndex = event.target.closest('[data-machine-index]')?.dataset.machineIndex;
      if (machineIndex !== undefined) {
        switchMachine(app, Number(machineIndex));
        return;
      }
      if (action === 'add-machine') {
        addMachine(app);
        return;
      }
      if (action === 'toggle-inline-machine-catalog') {
        app.classList.toggle('nsit-inline-catalog-open');
        if (app.classList.contains('nsit-inline-catalog-open')) {
          app.querySelector('[data-nsit-inline-catalog-search]')?.focus();
          scheduleInlineMachineCatalogSearch(app, true);
        }
        return;
      }
      if (action === 'close-inline-machine-catalog') {
        app.classList.remove('nsit-inline-catalog-open');
        return;
      }
      if (action === 'refresh-rate') {
        loadRate(app, true);
        return;
      }
      if (action === 'open-personalization') {
        openPersonalization(app);
        return;
      }
      if (action === 'open-buy-personalization') {
        openBuyPersonalization(app);
        return;
      }
      if (action === 'close-personalization') {
        closePersonalization(app);
        return;
      }
      if (action === 'close-buy-personalization') {
        closeBuyPersonalization(app);
        return;
      }
      if (action === 'move-buy-title-field') {
        const item = event.target.closest('[data-nsit-buy-title-field]');
        const target = event.target.dataset.direction === 'up' ? item?.previousElementSibling : item?.nextElementSibling;
        if (item && target) item.parentElement.insertBefore(item, event.target.dataset.direction === 'up' ? target : target.nextElementSibling);
        refreshBuyTitlePreview(app);
        return;
      }
      if (action === 'add-buy-title-field' || action === 'remove-buy-title-field') {
        const item = event.target.closest('[data-nsit-buy-title-field]');
        const destination = app.querySelector(action === 'add-buy-title-field' ? '[data-nsit-buy-title-field-order]' : '[data-nsit-buy-title-field-available]');
        if (item && destination) destination.append(item);
        refreshBuyTitlePreview(app);
        return;
      }
      if (action === 'add-buy-custom-tag') {
        const form = event.target.closest('[data-nsit-buy-personalization-form]');
        const input = form?.querySelector('[data-nsit-buy-custom-tag-input]');
        const list = form?.querySelector('[data-nsit-buy-custom-tag-list]');
        const value = input?.value.trim();
        if (value && list && !Array.from(list.querySelectorAll('[data-nsit-buy-custom-tag]')).some((item) => item.dataset.nsitBuyCustomTag === value)) {
          const tag = document.createElement('span');
          tag.className = 'nsit-custom-tag'; tag.dataset.nsitBuyCustomTag = value; tag.append(document.createTextNode(value));
          const remove = document.createElement('button');
          remove.type = 'button'; remove.dataset.action = 'remove-buy-custom-tag'; remove.setAttribute('aria-label', `删除 ${value}`); remove.textContent = '×';
          tag.append(remove); list.append(tag); input.value = '';
        }
        input?.focus();
        return;
      }
      if (action === 'remove-buy-custom-tag') {
        event.target.closest('[data-nsit-buy-custom-tag]')?.remove();
        return;
      }
      if (action === 'move-title-field') {
        const item = event.target.closest('[data-nsit-title-field]');
        const target = event.target.dataset.direction === 'up' ? item?.previousElementSibling : item?.nextElementSibling;
        if (item && target) item.parentElement.insertBefore(item, event.target.dataset.direction === 'up' ? target : target.nextElementSibling);
        refreshTitlePreview(app);
        return;
      }
      if (action === 'add-title-field' || action === 'remove-title-field') {
        const item = event.target.closest('[data-nsit-title-field]');
        const destination = app.querySelector(action === 'add-title-field' ? '[data-nsit-title-field-order]' : '[data-nsit-title-field-available]');
        if (item && destination) destination.append(item);
        refreshTitlePreview(app);
        return;
      }
      if (action === 'add-custom-tag') {
        const form = event.target.closest('[data-nsit-personalization-form]');
        const input = form?.querySelector('[data-nsit-custom-tag-input]');
        const list = form?.querySelector('[data-nsit-custom-tag-list]');
        const value = input?.value.trim();
        if (value && list && !Array.from(list.querySelectorAll('[data-nsit-custom-tag]')).some((item) => item.dataset.nsitCustomTag === value)) {
          const tag = document.createElement('span');
          tag.className = 'nsit-custom-tag'; tag.dataset.nsitCustomTag = value;
          tag.append(document.createTextNode(value));
          const remove = document.createElement('button');
          remove.type = 'button'; remove.dataset.action = 'remove-custom-tag'; remove.setAttribute('aria-label', `删除 ${value}`); remove.textContent = '×';
          tag.append(remove); list.append(tag); input.value = '';
        }
        input?.focus();
        return;
      }
      if (action === 'remove-custom-tag') {
        event.target.closest('[data-nsit-custom-tag]')?.remove();
        return;
      }
      if (action === 'toggle-traffic-usage') {
        const popover = app.querySelector('[data-nsit-traffic-usage-popover]');
        if (!popover || event.target.closest('button').disabled) return;
        popover.hidden = !popover.hidden;
        if (!popover.hidden) app.querySelector('[data-nsit-traffic-used]')?.focus();
        return;
      }
      const trafficPreset = event.target.closest('[data-nsit-traffic-used-preset]')?.dataset.nsitTrafficUsedPreset;
      if (trafficPreset !== undefined) {
        setTrafficUsage(app, trafficPreset);
        saveDraft(app); saveActiveMachine(app); renderMachineTabs(app);
        return;
      }
      if (action === 'open-machine-catalog') {
        openMachineCatalog(app);
        return;
      }
      if (action === 'open-registered-machine-configs') {
        openRegisteredMachineConfigs(app);
        return;
      }
      if (action === 'close-machine-catalog') {
        closeMachineCatalog(app);
        return;
      }
      if (action === 'close-registered-machine-configs') {
        closeRegisteredMachineConfigs(app);
        return;
      }
      const catalogResultIndex = event.target.closest('[data-catalog-result]')?.dataset.catalogResult;
      if (catalogResultIndex !== undefined) {
        const record = app._nsitCatalogResults?.[Number(catalogResultIndex)];
        if (record) applyCatalogRecord(app, record);
        return;
      }
      if (action === 'close') {
        closeModal(app);
        return;
      }
      if (action === 'close-buy') {
        app.classList.remove('nsit-buy-open');
        app.querySelector('.nsit-buy-modal').setAttribute('aria-hidden', 'true');
        return;
      }
      if (action === 'fill-buy') {
        fillBuyPost(app);
        return;
      }
      if (action === 'close-calc') {
        closeCalcModal(app);
        return;
      }
      if (action === 'toggle-calc-convert') {
        setCalcConvertOpen(app, app.querySelector('.nsit-calc-dialog')?.dataset.nsitConvert !== 'open');
        return;
      }
      if (action === 'fill-calc-remaining') {
        fillCalcRemaining(app);
        return;
      }
      if (action === 'fill-calc-convert') {
        fillCalcConvert(app);
        return;
      }
      if (action === 'refresh-calc-rate') {
        ensureRateTable(app, true);
        return;
      }
      if (action === 'add-calc-currency') {
        addCalcTarget(app);
        return;
      }
      if (action === 'remove-calc-currency') {
        removeCalcTarget(app, event.target.closest('button'));
        return;
      }
      if (action === 'clear-buy') {
        app.querySelector('#nsit-buy-form').reset();
        syncBuyPriceInputs(app); refreshBuyTitle(app); saveBuyDraft(app);
        app.querySelector('[data-nsit-buy-status]').textContent = '已清空表单。';
        return;
      }
      if (!action) return;
      if (action === 'fill' || action === 'fill-table') return;
      if (action === 'clear') {
        if (app._nsitMachines?.length > 1) {
          removeActiveMachine(app);
          saveDraft(app); refreshCard(app); refreshPricePreview(app); setStatus(app, '已删除当前单机。');
          return;
        }
        // 用 id 定位：收鸡模板的表单排在前面，querySelector('form') 会拿错。
        app.querySelector('#nsit-form').reset();
        app.querySelector('[name="tradeDate"]').value = today();
        app.querySelector('[name="remainingTraffic"]').value = '';
        app._nsitMachines[app._nsitActiveMachine] = machineSnapshot(app);
        syncInlineMachineCatalogState(app);
        refreshTitle(app);
        localStorage.removeItem(STORAGE_KEY); refreshCard(app); refreshPricePreview(app); refreshRemainingTrafficValidity(app); setStatus(app, '已清空表单。'); return;
      }
    });
    app.querySelector('[data-action="fill"]').addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      fillPost(app);
    });
    app.querySelector('[data-action="fill-table"]').addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      fillPost(app, 'table');
    });
    app.querySelector('[data-nsit-catalog-search]').addEventListener('submit', (event) => {
      event.preventDefault();
      searchMachineCatalog(app);
    });
    app.querySelector('.nsit-personalization-modal').addEventListener('click', (event) => {
      if (event.target === event.currentTarget) closePersonalization(app);
    });
    app.querySelector('.nsit-buy-personalization-modal').addEventListener('click', (event) => {
      if (event.target === event.currentTarget) closeBuyPersonalization(app);
    });
    app.addEventListener('submit', (event) => {
      if (event.target.matches('[data-nsit-personalization-form]')) {
        event.preventDefault();
        savePersonalizationForm(app);
      }
      if (event.target.matches('[data-nsit-buy-personalization-form]')) {
        event.preventDefault();
        saveBuyPersonalizationForm(app);
      }
    });
    app.querySelector('.nsit-trigger').addEventListener('click', () => {
      app.classList.add('nsit-open');
      app.querySelector('.nsit-modal').setAttribute('aria-hidden', 'false');
      restoreFromEditor(app);
      syncPriceFields(app);
      saveActiveMachine(app); renderMachineTabs(app);
      if (/!\[[^\]]*\]\(https:\/\/cdn\.nodeimage\.com\/i\//.test(editorContent(app))) app.querySelector('[name="generateCard"]').checked = true;
      const catalogRequired = syncInlineMachineCatalogState(app);
      scheduleInlineMachineCatalogSearch(app, true);
      (catalogRequired ? app.querySelector('[data-nsit-inline-catalog-search]') : app.querySelector('[name="postTitle"], [name="vendor"]'))?.focus();
      getNodeImageApiKey(true).catch(() => {});
    });
    app.querySelector('.nsit-buy-trigger').addEventListener('click', () => {
      app.classList.add('nsit-buy-open');
      app.querySelector('.nsit-buy-modal').setAttribute('aria-hidden', 'false');
      restoreBuyDraft(app);
      renderBuyPersonalization(app);
      const hasBuyDraft = ['buyVendor', 'buyModel', 'buyCpu', 'buyMemory', 'buyDisk', 'buyBandwidth', 'buyTraffic', 'buyRenewalCycle', 'buyRenewalAmount', 'buyPostRemarks']
        .some((name) => app.querySelector(`[name="${name}"]`)?.value.trim()) || Boolean(app.querySelector('[name="buyTags"]:checked')) || Boolean(app.querySelector('[name^="buyPriceValue-"]')?.value.trim());
      const defaultBuyTags = buyPersonalSettings().presetTags;
      if (!hasBuyDraft && defaultBuyTags.length) {
        app.querySelectorAll('[name="buyTags"]').forEach((input) => { input.checked = defaultBuyTags.includes(input.value); });
        refreshBuyTitle(app); saveBuyDraft(app);
      }
      applyBuyPersonalSettings(app);
      scheduleBuyMachineCatalogSearch(app, true);
      app.querySelector('[data-nsit-buy-catalog-search]')?.focus();
    });
    app.querySelector('.nsit-calc-trigger')?.addEventListener('click', () => openCalcModal(app));
    app.querySelector('.nsit-admin-call')?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-nsit-admin-call-action]');
      if (!button) return;
      const text = {
        admin: '@admin',
        minus: '-10+1 @admin',
        ai: '发现 AI，申请击毙 @admin',
        ad: '广告未发推广，申请处理 @admin',
        trade: '违规交易/拼车，申请处理 @admin',
        beg: '赛博乞讨，申请处理 @admin',
        offtopic: '建政/搬运，不适合讨论，申请处理 @admin',
        sensitive: '敏感信息发内版，申请处理 @admin',
        spam: '恶意水贴，申请处理 @admin',
      }[button.dataset.nsitAdminCallAction];
      if (text) insertEditorText(app, text);
    });
    app.querySelector('.nsit-modal').addEventListener('click', (event) => {
      if (event.target === event.currentTarget) {
        closeModal(app);
      }
    });
    app.querySelector('.nsit-buy-modal').addEventListener('click', (event) => {
      if (event.target === event.currentTarget) {
        app.classList.remove('nsit-buy-open');
        app.querySelector('.nsit-buy-modal').setAttribute('aria-hidden', 'true');
      }
    });
    app.querySelector('.nsit-calc-modal')?.addEventListener('click', (event) => {
      if (event.target === event.currentTarget) closeCalcModal(app);
    });
    wireFeatureFlagDialog(app);
    app.querySelector('.nsit-catalog-modal').addEventListener('click', (event) => {
      if (event.target === event.currentTarget) closeMachineCatalog(app);
    });
    app.querySelector('.nsit-registered-machine-configs-modal').addEventListener('click', (event) => {
      if (event.target === event.currentTarget) closeRegisteredMachineConfigs(app);
    });
    document.addEventListener('click', (event) => {
      if (!app.isConnected) return;
      closeTransientOverlays(app, event.target);
    });
    // 放在所有内部委托处理器之后：先让脚本自己的交互处理完，再截断冒泡到站点编辑器的事件
    if (insidePrivateMessageToolbar) isolateSiteEditorHandlers(app);
    applyEditorFeatureFlags(app);
  }

  injectBaseStyles();
  window[RUNTIME_KEY]?.disconnect?.();
  installCommentListResponseListener();
  const observer = new MutationObserver(() => {
    renderLuckyTrigger();
    runLuckyWriteback();
    showLuckyWritebackResult();
    renderLuckyNotifyEntries();
    renderLuckyAnnounceButton();
    initialize();
    renderRepliedPostMenu();
    renderRepliedPostLabels();
    ensurePostFilterTrigger();
    filterPostListItems();
    renderTradeStatusActions();
  });
  window[RUNTIME_KEY] = observer;
  observer.observe(document.documentElement, { childList: true, subtree: true });
  installLuckyRuntime();
  installLuckyNotifyRuntime();
  installLuckyAnnounceRuntime();
  renderLuckyTrigger();
  runLuckyWriteback();
  showLuckyWritebackResult();
  renderLuckyNotifyEntries();
  renderLuckyAnnounceButton();
  // 非第一页进帖子时先把开奖参数解析好，用户点回复才能立刻记录
  void resolveCurrentDraw();
  runLuckyNotifyChecks();
  runLuckyAnnounceFromUrl();
  initialize();
  installPostFilters();
  renderRepliedPostMenu();
  renderRepliedPostLabels();
  installTradeStatusActions();
  renderTradeStatusActions();
  syncRepliedComments();

  // 功能开关挂在油猴菜单里：编辑页、帖子页、列表页都能打开同一个设置框
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('功能开关', () => openFeatureFlagDialog(featureFlagHost()));
    // 手动填 NodeImage API Key：浏览器里 nodeimage.com 登录态失效时不用等重新登录；留空则清除。
    GM_registerMenuCommand('设置 NodeImage API Key', () => {
      const current = typeof GM_getValue === 'function' ? GM_getValue(NODEIMAGE_KEY, '') : '';
      const input = window.prompt('填写 NodeImage API Key（留空则清除已保存的 Key）', current);
      if (input === null) return;
      const key = input.trim();
      if (typeof GM_setValue === 'function') GM_setValue(NODEIMAGE_KEY, key);
      window.alert(key ? 'NodeImage API Key 已保存。' : '已清除已保存的 NodeImage API Key。');
    });
  }
})();
