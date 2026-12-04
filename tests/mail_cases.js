const t={start:'2027-03-20',days:3};
const cases=[
 ['えきねっと風（項目ごとに改行）',`■乗車日\n2027年3月20日（土）\n■列車\nかがやき505号\n■区間\n東京（08:24発）→金沢（11:20着）\n■座席\n7号車 5番A席\n■予約番号\nAB12C`, {service:'かがやき 505 号',from:'東京',to:'金沢',start:'08:24',end:'11:20',seat:'7 号車 5 番 A 席',bookNo:'AB12C',d:20}],
 ['全角数字・時分',`乗車日：２０２７年３月２０日\nはくたか５５５号　東京駅　９時００分発　金沢駅　１２時０５分着\n３号車１０番Ｄ席\nお問い合わせ番号：ＸＹ９８７`, {service:'はくたか 555 号',from:'東京',to:'金沢',start:'09:00',end:'12:05',seat:'3 号車 10 番 D 席',bookNo:'XY987',d:20}],
 ['駅名と時刻が別の行',`3月20日\nあずさ 5号\n新宿\n7:30発\n松本\n10:08着\n4号車 6番C席`, {service:'あずさ 5 号',start:'07:30',end:'10:08',seat:'4 号車 6 番 C 席',d:20}],
 ['乗車駅・降車駅の項目',`乗車日 2027/03/21\n列車名 のぞみ 123号\n乗車駅：東京\n降車駅：新大阪\n発車時刻 10:00 到着時刻 12:27\n予約番号：Q1W2E3`, {service:'のぞみ 123 号',from:'東京',to:'新大阪',start:'10:00',end:'12:27',bookNo:'Q1W2E3',d:21}],
 ['特急（ひたち）',`2027年3月22日 ひたち 7号 上野 9:00発 → いわき 11:18着 5号車 3番A席`, {service:'ひたち 7 号',from:'上野',to:'いわき',start:'09:00',end:'11:18',d:22}],
 ['ANA 便',`ご予約内容\n予約番号：1234\n搭乗日：2027年3月20日\nANA 0751便 羽田(08:10) → 小松(09:15)`, {service:'NH 751 便',from:'羽田',to:'小松',start:'08:10',end:'09:15',d:20}],
 ['宿（じゃらん風）',`じゃらんnet 予約通知\n宿名：OMO5金沢片町\nチェックイン日：2027年3月20日（土）\n泊数：2泊\nチェックイン時刻：16:00\n予約番号：0Y1234567\n住所：石川県金沢市片町1-1`, {kind:'stay',name:'OMO5金沢片町',nights:2,checkin:'16:00',bookNo:'0Y1234567',d:20}],
 ['宿（チェックアウト日から泊数）',`宿泊施設：ホテル金沢\n到着日：2027/3/20\nチェックアウト日：2027/3/22\n1泊朝食付き`, {kind:'stay',name:'ホテル金沢',nights:2,d:20}],
];
let ng=0;
for(const [name,txt,exp] of cases){ const r=parseMail(t,txt)[0]||{}; const got={...r, d:r.date&&r.date.getDate()}; const bad=Object.keys(exp).filter(k=>String(got[k])!==String(exp[k])); if(bad.length){ng++;console.log('NG',name, bad.map(k=>k+': got '+got[k]+' / want '+exp[k]).join(' | '));} else console.log('ok',name); }
console.log("NG", ng, "/", cases.length); process.exit(ng ? 1 : 0);
