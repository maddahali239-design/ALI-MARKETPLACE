/* Collections, product artwork and the starter catalogue. Shared by the store, the seller panel and the admin panel. */
const CATS=[
{id:'clothing',c:'#fde4ec',n:['Clothing','ملبوسات','الملابس','कपड़े','服装','Ropa','Vêtements','Kleidung','Giyim','Roupas','Одежда']},
{id:'electronics',c:'#e1ecff',n:['Electronics','الیکٹرانکس','الإلكترونيات','इलेक्ट्रॉनिक्स','电子产品','Electrónica','Électronique','Elektronik','Elektronik','Eletrônicos','Электроника']},
{id:'decor',c:'#e5f3e4',n:['Home Decor','گھر کی سجاوٹ','ديكور المنزل','होम डेकोर','家居装饰','Decoración','Décoration','Wohndeko','Ev dekoru','Decoração','Декор']},
{id:'gadgets',c:'#efe6ff',n:['Gadgets','گیجٹس','الأدوات الذكية','गैजेट','智能设备','Gadgets','Gadgets','Gadgets','Cihazlar','Gadgets','Гаджеты']},
{id:'watches',c:'#fff0d4',n:['Watches','گھڑیاں','الساعات','घड़ियाँ','手表','Relojes','Montres','Uhren','Saatler','Relógios','Часы']},
{id:'mobile',c:'#dcf4f5',n:['Mobile Accessories','موبائل لوازمات','إكسسوارات الجوال','मोबाइल एक्सेसरीज़','手机配件','Accesorios móviles','Accessoires mobiles','Handyzubehör','Telefon aksesuarı','Acessórios de celular','Аксессуары']},
{id:'toys',c:'#ffe7da',n:['Toys','کھلونے','الألعاب','खिलौने','玩具','Juguetes','Jouets','Spielzeug','Oyuncaklar','Brinquedos','Игрушки']},
{id:'beauty',c:'#f8e6f6',n:['Beauty & Care','خوبصورتی','الجمال والعناية','ब्यूटी','美妆个护','Belleza','Beauté','Beauty','Güzellik','Beleza','Красота']}];

/* ---------- product artwork (original drawings) ---------- */
const K='#2b2440';
const R=(x,y,w,h,r,f)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`;
const C=(x,y,r,f)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const P=(d,f)=>`<path d="${d}" fill="${f}"/>`;
const L=(d,s,w=5)=>`<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ART={
tee:c=>P('M32 18L12 30l9 17 9-4v41h40V43l9 4 9-17-20-12q-18 14-36 0z',c),
hoodie:c=>P('M33 20q17-22 34 0l19 13-9 40-8-2v15H31V71l-8 2-9-40z',c)+L('M38 22q12 20 24 0M45 36v14M55 36v14','#fff8',3)+R(37,62,26,13,4,'#0002'),
dress:c=>P('M38 12h6q6 9 12 0h6l-4 26 22 50H20l22-50z',c)+L('M41 39h18',K,3),
jeans:c=>P('M30 12h40l6 76H56l-6-48-6 48H24z',c)+L('M31 21h38M50 22v18','#fff9',2),
shoe:c=>P('M10 48l18-8 14 12q20 12 42 12 8 2 6 12H12q-6-12-2-28z',c)+R(10,72,81,8,4,K)+L('M36 52l8-6M44 58l8-6','#fff',3),
bag:c=>L('M35 36q0-24 15-24t15 24',K)+R(18,34,64,52,9,c)+R(43,46,14,9,3,'#fff9'),
laptop:c=>R(20,22,60,42,5,K)+R(25,27,50,32,2,c)+P('M8 68h84l-6 10H14z','#8a86a0'),
tv:c=>R(8,18,84,54,5,K)+R(13,23,74,44,2,c)+P('M13 67l26-26 14 14 12-9 22 21z','#fff6')+L('M35 82h30M50 73v8',K),
headphones:c=>L('M20 60V48a30 30 0 0160 0v12',K,7)+R(12,52,19,32,9,c)+R(69,52,19,32,9,c),
camera:c=>R(32,20,24,14,4,K)+R(12,30,76,50,9,c)+C(50,55,19,K)+C(50,55,11,'#7fb4ff')+C(46,51,3,'#fff')+C(76,41,4,'#fff'),
speaker:c=>R(27,10,46,80,13,c)+C(50,32,9,K)+C(50,63,17,K)+C(50,63,7,'#fff8'),
lamp:c=>P('M32 14h36l14 34H18z',c)+L('M50 48v34M34 86h32',K,6)+C(50,52,5,'#ffd25a'),
vase:c=>L('M50 38V14M50 28l-14-12M50 24l14-12','#3d8b57',4)+C(36,15,7,'#ff7ea0')+C(65,11,7,'#ffb21a')+C(50,11,7,'#ff7ea0')+P('M40 38h20l-3 10q20 12 11 36-2 6-8 6H40q-6 0-8-6-9-24 11-36z',c),
frame:c=>R(18,12,64,76,3,K)+R(24,18,52,64,0,'#fff')+R(31,25,38,50,0,c)+C(58,38,6,'#ffd25a')+P('M31 75l15-24 11 14 5-6 7 16z','#2f7a5b'),
cushion:c=>P('M16 18q34 9 68 0-9 32 0 66-34-9-68 0 9-34 0-66z',c)+L('M36 36l28 30M64 36L36 66','#fff7',4),
plant:c=>P('M50 58Q18 52 22 22q28 4 28 36zM50 58q-2-38 24-48 14 32-24 48z','#3d8b57')+P('M28 58h44l-7 32H35z',c),
drone:c=>L('M25 32l25 20 25-20M25 72l25-20 25 20',K)+[[25,30],[75,30],[25,72],[75,72]].map(p=>R(p[0]-15,p[1]-5,30,4,2,'#9a95ad')+C(p[0],p[1],5,K)).join('')+R(35,40,30,24,9,c)+C(50,52,6,'#fff'),
vr:c=>L('M10 46q40-34 80 0',K,6)+R(14,36,72,38,16,c)+R(24,46,52,18,9,K),
gamepad:c=>P('M28 28h44q16 2 20 40 0 18-13 14L65 66H35L21 82Q8 86 8 68q4-38 20-40z',c)+L('M30 40v14M23 47h14','#fff')+C(66,43,4,'#fff')+C(75,52,4,'#fff'),
robot:c=>L('M50 24V12',K,4)+C(50,10,5,'#ff7ea0')+R(26,22,48,34,10,c)+C(40,39,6,'#fff')+C(60,39,6,'#fff')+R(32,60,36,26,7,c)+L('M24 64l-8 14M76 64l8 14M40 86v6M60 86v6',K),
ring:c=>L('M50 14a36 36 0 11-.1 0',c,13)+C(50,14,5,'#fff'),
watch:c=>R(36,6,28,88,8,c)+C(50,50,27,K)+C(50,50,21,'#fff')+L('M50 37v13l10 8',K,4),
smartwatch:c=>R(36,6,28,88,8,c)+R(24,26,52,48,15,K)+R(30,32,40,36,9,'#16324a')+L('M34 52h9l5-10 6 18 4-8h9','#5ee6b0',3),
phonecase:c=>R(28,8,44,84,11,c)+R(33,13,18,20,6,K)+C(39,19,3,'#9bc7ff')+C(45,27,3,'#9bc7ff')+C(50,60,10,'#fff6'),
charger:c=>L('M38 22V8M62 22V8',K,6)+R(24,22,52,48,10,c)+P('M54 30L38 50h10l-3 14 17-22H52z','#fff')+L('M50 70q0 22 30 20',K),
powerbank:c=>R(26,10,48,80,12,c)+[0,1,2,3].map(i=>C(36+i*9.5,22,3,i<3?'#6dffb0':'#fff6')).join('')+P('M54 36L38 60h10l-3 18 19-28H53z','#fff'),
cable:c=>L('M24 20q50-8 44 24T34 66q-6 24 40 18',c,7)+R(12,10,16,22,4,K)+R(72,76,20,16,4,K),
earbuds:c=>R(18,48,64,40,18,c)+L('M18 62h64','#0003',2)+[30,62].map(x=>C(x+4,24,11,c)+R(x,26,8,20,4,c)).join(''),
bear:c=>C(28,22,12,c)+C(72,22,12,c)+C(50,42,30,c)+R(30,66,40,26,13,c)+C(50,50,13,'#fff9')+C(39,36,4,K)+C(61,36,4,K)+C(50,46,4,K),
car:c=>P('M24 52l10-22h32l14 22z',c)+R(8,48,84,24,10,c)+P('M36 36h12v14H28zM53 36h11l9 14H53z','#fff')+C(28,74,11,K)+C(72,74,11,K)+C(28,74,4,'#fff')+C(72,74,4,'#fff'),
blocks:c=>R(12,54,36,34,4,c)+R(52,54,36,34,4,'#ffb21a')+R(32,18,36,34,4,'#3f8cff')+[22,38,62,78].map(x=>R(x-5,49,10,6,2,'#0003')).join(''),
ball:c=>C(50,50,38,c)+L('M12 50h76M50 12q-30 38 0 76M50 12q30 38 0 76','#fff',3),
bottle:c=>R(40,8,20,16,4,K)+R(28,22,44,70,13,c)+R(34,45,32,26,4,'#fff'),
lipstick:c=>P('M40 40V22l20-12v30z',c)+R(37,38,26,18,2,'#d9b25f')+R(32,54,36,36,4,K),
jar:c=>R(24,22,52,18,5,K)+R(18,38,64,48,14,c)+R(30,52,40,20,4,'#fff'),
dryer:c=>R(14,18,66,36,18,c)+R(76,22,12,28,3,K)+P('M32 50h20l-6 40H30z',c)+C(32,36,9,'#fff8')
};
const art=(a,c)=>`<svg viewBox="0 0 100 100" aria-hidden="true">${ART[a](c)}</svg>`;


