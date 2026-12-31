import type { Locale } from '@/lib/alsvid-api';

// 服务页 FAQ 唯一数据源：可见手风琴与 FAQPage JSON-LD 共用，逐字一致。
// 答案只写已公布/可核验口径，未公布事项明说未公布，不编造参数与政策。
export const SERVICE_FAQS: Record<Locale, { cat: number; q: string; a: string }[]> = {
  zh: [
      { cat: 1, q: 'ALSVID 电助力自行车单次充满电可以骑行多远？', a: '续航因车型、配置、载荷、路况和助力设置而异。请以对应车型正式发布的参数和随车文件为准；当前页面没有可核验的续航承诺。' },
      { cat: 1, q: '整车折叠需要工具吗？需要多长时间？', a: '不同车型的操作方式请以随车说明书为准。请先查看本页已发布的车型资料；如未找到对应说明，请联系客户服务确认。' },
      { cat: 2, q: '电池可以拆卸下来在室内单独充电吗？', a: '电池是否可拆卸取决于具体车型和配置。请查阅随车文件或联系客户服务确认，不要在未确认前拆卸。' },
      { cat: 2, q: '冬天低温会对电池寿命和续航有影响吗？', a: '温度和使用条件可能影响电池表现。请遵循对应车型随车文件中的储存、充电和使用说明；相关资料尚未在本页面发布。' },
      { cat: 3, q: '如果车辆在欧洲其他国家出现故障，该如何维修？', a: '请先联系客户服务核实当地可用的授权维修渠道和适用保障。当前官网没有可查询的公开服务网点。' },
      { cat: 3, q: '退换货流程是怎样的？', a: '请查看适用的销售条款和订单文件，或联系客户服务确认适用条件与办理方式。' }
  ],
  de: [
      { cat: 1, q: 'Wie weit kann ich mit einer Akkuladung fahren?', a: 'Die Reichweite hängt von Modell, Ausstattung, Zuladung, Strecke und Unterstützungsstufe ab. Maßgeblich sind die veröffentlichten Modellangaben und Fahrzeugunterlagen; hier liegt derzeit keine überprüfbare Reichweitenzusage vor.' },
      { cat: 1, q: 'Benötige ich Werkzeug zum Zusammenklappen?', a: 'Die Bedienung hängt vom jeweiligen Modell ab. Bitte prüfen Sie die veröffentlichten Modellunterlagen auf dieser Seite. Falls die benötigten Hinweise fehlen, wenden Sie sich an den Kundenservice.' },
      { cat: 2, q: 'Kann der Akku zum Laden entnommen werden?', a: 'Das hängt vom Modell und der Ausstattung ab. Bitte prüfen Sie die Fahrzeugunterlagen oder wenden Sie sich vor dem Ausbau an den Kundenservice.' },
      { cat: 2, q: 'Funktioniert der Akku auch im Winter zuverlässig?', a: 'Temperatur und Nutzung können die Akkuleistung beeinflussen. Bitte beachten Sie die Hinweise in den Fahrzeugunterlagen; diese sind auf dieser Seite noch nicht verfügbar.' },
      { cat: 3, q: 'Was mache ich bei einem Defekt im europäischen Ausland?', a: 'Bitte kontaktieren Sie unseren Kundenservice, um verfügbare autorisierte Werkstätten und die geltenden Leistungen zu prüfen. Eine öffentliche Servicestellenliste ist derzeit nicht verfügbar.' },
      { cat: 3, q: 'Wie läuft eine Rücksendung ab?', a: 'Bitte prüfen Sie die für Ihre Bestellung geltenden Verkaufsbedingungen oder wenden Sie sich an den Kundenservice, um Voraussetzungen und Ablauf zu klären.' }
  ],
  en: [
      { cat: 1, q: 'What is the riding range on a single charge?', a: 'Range varies with model, configuration, load, route, and assist settings. Refer to the published model information and bike documents; this page does not currently have a verified range claim.' },
      { cat: 1, q: 'Are tools required to fold the bike?', a: 'Folding instructions depend on the model. Check the published model documents on this page; contact customer support if the relevant instructions are not available.' },
      { cat: 2, q: 'Can the battery be removed for indoor charging?', a: 'This depends on the model and configuration. Check the bike documents or contact customer support before attempting to remove it.' },
      { cat: 2, q: 'Does cold winter weather affect battery life?', a: 'Temperature and use can affect battery performance. Follow the instructions in the bike documents; they are not yet available on this page.' },
      { cat: 3, q: 'How do I get service if travelling abroad in Europe?', a: 'Contact customer support to confirm available authorized workshops and applicable coverage. A public service-location directory is not currently available.' },
      { cat: 3, q: 'How do returns work?', a: 'Check the sales terms and order documents that apply to your purchase, or contact customer support to confirm the requirements and process.' }
  ],
};
