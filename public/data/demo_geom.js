/**
 * Paquete protegido de geometría de demostración web (16-bit XOR para lienzo <canvas>).
 * Vehículo de muestra oficial: 2026 Mazda CX-30 4P SUV (Tint y PPF).
 */

const _MASK = 179;
const _HERO_CACHE = new WeakMap();
const _WB_CACHE = new Map();

const TINT_META = {
  module: 'TINT',
  year: '2026',
  make: 'Mazda',
  model: 'CX-30 4P SUV',
  version: 'Estándar',
};

const PPF_META = {
  module: 'PPF',
  year: '2026',
  make: 'Mazda',
  model: 'CX-30 4P SUV',
  version: 'Estándar',
};

const TINT_ITEMS = [
  {
    "id": "t_pdi",
    "code": "PDI",
    "name": "Puerta Delantera Izquierda",
    "category": "Puertas Delanteras",
    "module": "TINT",
    "cmW": 87.1,
    "cmH": 35.5,
    "inKit": true,
    "blob": "stDtVieNYX6bwAjyD/mUY4OAY8j3Su9gaxl7o99Gx51TrFO/xh7fuzpOqs+tiw3uCjKyhekWK8Pf9bqahGtGPw/v0veadl7MJSjqN7D1dt88rALWyL6PeFS4G/3g4qxrbOwhAfoYoyuHSGJsFZT7j5rsUHwvoNmYvDZGPklPR3nGq9SzU2FUCOmv5Nt+cWOq7GCZlJsuLOgBQ7ITuGcNZzYenW6joQwzWXh/7c8x7sV8nVmAygvQ91CMu0kmFkLzpGLaRzLdVVyIueSuHkRn5Y3vFsl7opnJ4hIApliCu5zXLhL/RlmaQUXCbcDUPvyvW4ZPGuIj3hh6y0kTkYA+zBphrpuD216zBB3u/JSQfi8VRI5fZgIB8ufHiSRYNj0lLUqQWLSbFHlSJnjI8erk336eUR/KEt0cV19JGCPNtSKoISEqPJGtDoEPHtIWb48d7vr9DjVccQ6qyOUFHj5Z3ZOhzYwHD0Fpe8m1xe+KKUNjSZ261w=="
  },
  {
    "id": "t_pde",
    "code": "PDE",
    "name": "Puerta Delantera Derecha",
    "category": "Puertas Delanteras",
    "module": "TINT",
    "cmW": 87.1,
    "cmH": 35.4,
    "inKit": true,
    "blob": "stDtVieNYYFkwAgN8PmUmXyAYysISu+blBl7YSBGx2+srFNEOR7fQcVOqjRSiw0R9TKyhBcWKzwg9bpge2tGwPDv0ghldl4w2ijqyE/1diDDrAIpN76Pi6u4GwIf4qyUk+wh5QUYo9t4SGKT6pT7d2XsUI7QoNlrQzZGxrZPR4Y5q9RMrGFU9xav5CSBcWNSE2CZaGQuLBf+Q7LtR2cNmMkenZ1coQzNpnh/EjAx7j6DnVl8NQvQDK+Mu7fZFkIAW2LapM3dVaB3ueRt4URnG3LvFjeEopk6HRIAVaeCu2AoLhIBuVmag7rCbT0rPvxRpIZP2x0j3uSFy0nyboA+NOVhrmV8215K+x3uAWuQftXqRI6tmQIBCxjHidWnNj3Y0kqQpUubFIWtJng1DurkL4GeUeY1Et3+qF9J6tzNtdhXISHow5Gt7H4PHhDpb4/hEfr96spccQpVyOX+4T5ZL2yhzXT4D0GShMm1PxCKKbycSZ1FKA=="
  },
  {
    "id": "t_pti",
    "code": "PTI",
    "name": "Puerta Trasera Izquierda",
    "category": "Puertas Traseras",
    "module": "TINT",
    "cmW": 63.3,
    "cmH": 35.6,
    "inKit": true,
    "blob": "stDtQyfwn4Rkpw0I8BDNnHz3jSUIqTi0lNKsNCD7ENWsuYVpOHEJksQ3fdBQnuHb3XtVImmS2Vz2yEOwjq69KCtqLJjYmKFPafgVbv5kibNz//1jmBVxbwWn5T6xl1n+PlfPiaC+RH/bLb0ieCklsu1EjvesAwpGLZCurIEizh4T8VUMuf7YtwbqbDGT1/OSGBcGkG2NjYrxIBiURg2nw8qwR61R1NRIqByVQD7CAoas1KsYG1bRn4HWT8z2aq3DdN8z7+EdieBfoCQKzHWynUEFuES2kj4sKg68A5/ROvYTja5qh6QlzPss0WFv7E2s44T5iVfqdbfKXeG3Ppadp7GxH+VYtp67ZkcqlPHQtoB9T0KWCMTO25QqWgogmOberGZyUDhQ/+TE"
  },
  {
    "id": "t_pte",
    "code": "PTE",
    "name": "Puerta Trasera Derecha",
    "category": "Puertas Traseras",
    "module": "TINT",
    "cmW": 63.3,
    "cmH": 35.6,
    "inKit": true,
    "blob": "stDtQycPYIFkWPIN8O8ymXwIciUIVsexlC1TOCAE796sRnpiOI72j8TIgtVQYR7k3YSqJmltJln2N7y1jlFC1SqV053YZ15LaQfqU/6bdrNzAAJkmOqOaAVYGkKxaKb7PqgwiaBBu3jb0kIneNbav+27cfes/PVCLW9RrIHdMRsTDqoBuQEntwYVkzWTKAySGOj5lG1ycofx3+eYRvJYzMpPuKZRKytIqONqRD49/YOsK1QcG6kumIEpsNH2lVLPdCDM4OHiduBfX9sPzIpN5kH6R3m2bcEsKvFDB58uxfYTclFvh1vayfvTLmVvE7Ks43sGglcVirfKoh67PmlioLFO4P5YSWG7ZrjVmPEvSY19sL2KCDsx1JTVpQ4gZxnbrJmNUDivAOHE"
  },
  {
    "id": "t_cti",
    "code": "CTI",
    "name": "Cuarto Trasero Izquierdo",
    "category": "Cuartos Traseros",
    "module": "TINT",
    "cmW": 13.6,
    "cmH": 19.3,
    "inKit": true,
    "blob": "stDtfyeqPuqGWbbpF5wuEZA91Kvmt1rDZEnIFtLzaQpf8f9lzcd0bTJVDaungJIWJJMje5EaUxcPKcJheykyw/DpvXploTfI2qaO708SKcjDSlg4N4LbjqvKVQofE+xFk9d3YgeP/qF7Y3Fy7mjjKmFMUtjUrcRUT5lfH7pyGTw01ogMrzUIDRLIuPCELzjMDorJtnnwRhb7wtytTbhinsah8LZQ7n+lobsKBzKrlqSDPyKJNPuuka2WOjrVRseiXRFQDNZQ3dpvp2/0983wyniuiUL0qh6HZymMUMozO2dMEZb37uMSCog8/lARSWvIa2en/MZgI6FQFayMnHPbBBg1d4qVfPUhI8Nb17KTwZtCVj8RMTVM1KDc1MwKwnwSjXnS1iUsWbfdOyc2RSmias0EGIpmy+/W/r1yVocbiTIJegeTmyaF8CXVCmewdZNAPIXo5chKYCxU7OpP4H9UqG3JxqT58Ej6hsu9CxPmL7qYGZhHLYwVy7IHhhFHovt+xO1scVLl4IPvBFVefqzJkO5oPTie0bApD5smK4J+nlsAnQaSj9WRkwdy4yuBeHQXPOn5qodHeqULSfetjkcDQBEh7LW0z2n7HgDajvZBXA9tTiZNkzqumjY="
  },
  {
    "id": "t_cte",
    "code": "CTE",
    "name": "Cuarto Trasero Derecho",
    "category": "Cuartos Traseros",
    "module": "TINT",
    "cmW": 13.6,
    "cmH": 19.3,
    "inKit": true,
    "blob": "stDtfyeqPhV5WbYW6Jwu7m891FQZt1o8m0nI6S3zafWg8f+SMsd0ks1VDVRYgJLp25MjhG4aU+jwKcKehCkyPA/pvYWaoTc3JaaOELASKTc8SljHyILbcVTKVf3gE+y6bNd3nfiP/l6EY3GNEWjj1Z5MUicrrcSrsJlf4EVyGcPL1ojzUDUI8u3IuA97Lzg78YrJSYbwRukEwtxSsrhiYTmh8Emv7n9aXrsK4c2rllt8PyJ2y/uublKWOsUqRsddohFQ8ylQ3SWQp28LCM3wNYeuib0Lqh54mCmMrzUzO5izEZYIEeMS9Xc8/q/uSWs3lGenAzlgI1evFaxzY3Pb4+c1d3VqfPXe3MNbKE2TwW29Vj/uzjVMK1/c1DP1wnzScnnSJtosWUAiOyfJuimilTIEGHWZy+8pAb1yqXgbic32egdsZCaFD9rVCphPdZO/w4XoGjdKYNOr7OqwH39UX5LJxlsG8Eg9ecu99OzmL0pnGZi40owVNE0Hhu64ovuBO+1sjq3l4HwQBFWhgazJbxFoPcdh0bDu8Jsm1H1+nqT/nQZ6cNWRbPhy49R+eHTow+n5VXhHelr0SfdbcUcDv+4h7EpLz2kE4QDacQlBXPCSTiaybDquZck="
  },
  {
    "id": "t_vt",
    "code": "VT",
    "name": "Vidrio Trasero (Medallón)",
    "category": "Vidrio Trasero",
    "module": "TINT",
    "cmW": 97.9,
    "cmH": 51.7,
    "inKit": true,
    "blob": "stDtjidE4YyKi6ZrHvYjZ5IX43D45mfEZd7tIdS+IsJbRKYEw7giQDkVac2vofAAI85LY5cfxYILxFQ/frGph/GqIANjv61F3sMfFUZ0gBLIVvolJ1x2SbgB4GQ+7FppqH/M2l7ZQQwTsLW7kgwp6eWcnbVYrREc34SF9iSu+KysPm9rAvPiRrKrUVkgNMxFsWY68MBduONVBCu9mE6I1R1bGa6T6pfkbEfs1PSfcg99qsJ59TRzY26R408XWxCuma6D+QnREAWr2Kk6OrRKTbsDMUlMXqBx1ugyrGDVgzXs2RCFeGyfbQTbaqmR3Mn8Hct8BKzi9yk7oW422WMVJ1c7gH3EBg5geOOvcu2JzOZhHS3EFACjOYhINnM7So0itRkULTfQnyDA9+qoUfBJ/d13/MloonMB9L7goYDDEfgMZYM1mhgSbSBfqVm3M0ouNsozIceVoL1FcDP69fqA23tPEOfis6HdmbRRWzFtz4C48XTAAKD6qp+ma8FxLwjp9Gabpxl9GVSsX6/RPcAyzazoweLeBUwvToXb+MBvZuJIVvIY04d+kTQnCr2pm5bv3sQiqH8Er17Shzn9xCTDMFJnVQ30TtkBS59jBsQo/AFKpI5hspEDRy+aitOdrzerEmSmBofWKMf7itNUbz9KmeOjwWRVv0UAz1XB1jf1znW43USAKQzA1JSdQPMe4MX/kqA9KOY="
  },
  {
    "id": "t_fp",
    "code": "FP",
    "name": "Franja Parabrisas",
    "category": "Franja Parabrisas",
    "module": "TINT",
    "cmW": 113.1,
    "cmH": 21.3,
    "inKit": false,
    "blob": "sdDtjicGiuqZ9TPpCHmoUYjDYST5aeYseSR3s8oE1AVLGkQC3e/Ezye4tSexP1VdAw3kvrZBZBkpZ/WxW9oV0NX/h8JBOAiP/FG9OmfZLljrPlsIHUrXsICwQIoz2/2vvtlp0Sjf4vVLAxbO3UuKylA7P+ThtrPUc2UnRYYNWLYJwsyRnIpAriBeyOiz3l5CPbCsnzdPPKqp7alPHGEVc5A6hmoD5ApU/+d+YWpL4sTlF1fCUJnbOsMhT0+2drNjOMAny6o9qy0UXh/YnvmDMxfc9ODVjHhLW6Lt/eLOUdiZwco5Ec1GK1rCs1zCzy91VKiY55ZzFDoAjIH66+H6J27EbizBLuNJdQdUHvohyNl+qzzgCQSw+5WSJOIg1JhKrEoMaDi1gO7EMvRtUKpvc9wS1r5phEED9tTRmoMmIAoId7PrnYcC+SJ2sv24ZiXmNZNNiMOYxUhZ3Fzo73bkmX3ADDfrp4TikRx8Xgde+KCAVkWwCOXx35KXYxhrfhRK/KeebG46GJTfjaqfMXo2Rr3RwkTJak67Vvfa9+MjZ5VdAvHkIqJ6if4+D3wC/JM/i7InqjMfq1KrcjyX457ApWuwVHTyvtnzSTJtqN86/otOO4rmvAgHjyIQk0aYbCzLFXW4iYMRNWb4O8GQbQNaLeL673hWF2NuyyX0Rj/DiZazpQIKJxaPIpuEOAQPGaXbguJWTvUUdU6C/bCWGokKecYFuOGVkVVWzCw31NK4I0LCM5g5s8a1rIBA4VzOwunt306NcNrZW4ZtpJkBSzAiltS7JDfoDU+l4ZAbKkprUV6c5UXMqWuSesrecfPwM5xY8LY1oIbZYDvRS3usD8XiEflD0IsL1b3+ezdVchWhCeZtLNZbP58JzcUCGER9dRi/9PigJwJjTIzG3gYK+0lVpu7FZNIgMEYrK6nmbP8cTOtUkA10GAFL+gBqyX0h8/j/7k6beczuTeSYCopsrfcfBOZjDZzo/A4pY3mUqG7nUTpPdNnEwgpuUQ+Wx93aIllpQa7X9M46JYMOxeIcTVD4u3XaKRFMbYL5//BQY1SLN7z2BsjaLpEUSg=="
  },
  {
    "id": "t_pi",
    "code": "PI",
    "name": "Parabrisas Completo",
    "category": "Parabrisas",
    "module": "TINT",
    "cmW": 141.5,
    "cmH": 75.8,
    "inKit": false,
    "blob": "stDtjie7HoFkPbp48M8WW32P7OELb3LtklaTWSnlNlGnCKlCN8EaUdZqZixGeOVTxYBaTXTP18PpaEC8n4u9nCwVLia65KO9B34UmJa5iaUUtv0U41pxRHvL5THSA1k8WmzGSlctUHhnUaeo5Dk6UGqJiZjR5gTySCqTkL1N7hgyo3XXpxL7/hu0SDWPuerlAcwTdXIThx3t92XqV8XQbdp4X/ZNedQQsD6jmCNUMTGu14SoGOUI65vxmPHuzV8WYbrG0vTfSq9IKvnT23BllFaqESqgspzvNG4L4bi4tsk9yCLpswGxgcMKRzpQyN2iq15r6xjV5gSY0H3ha7MBNOYXlD1xghsTzUGrd1kpyOPVmDi3oSO3eT2HImCKOp71By4FAJREiM904v725yBkbhwY0iWvskFtP9LVXVFFKLXUiL+reLAyDsyahoBawBrH18JpiySA5Za45XxCDZn7ZYKda28Xw+cMdH8SZeIbgMxvYTc03IK88kEtM3m23Ea+OyekWaHWMNEe0Ylxjd8roQMI2Fp3nlaT62XNTF7HcITRHef2RJFqvL0RGQQmeYT8qDUz3AsXpc7bFzqoNubGZb5hUgA3rN4wj1FqsRiV94ya/oCZaywNYvavnshAAiMo87O0R2WZOekYUsYHiUBFeAra+XW68kpGOw3VRct9sA1FU1Gp3pTPRWejdc/xVtnsfF/CJQg="
  }
];
const PPF_ITEMS = [
  {
    "id": "p_capo",
    "code": "CAP",
    "name": "Capó Envuelto PPF",
    "category": "Capó y Frente",
    "module": "PPF",
    "cmW": 156.3,
    "cmH": 54.3,
    "inKit": true,
    "blob": "stDtjidE4X6bEq3WD+E4xoMr0yD3T1muahTHw9y2RGZXudeiwvNXkz2SJLanLaTMKlIR552bluUGwgSYcGaEluHRFjp0lJpSyDssAFrpsVnVoMpjLoBdEZtYxQ1TMUQcx2LX8F27WUQbHKKXjE48UQlnjxSmkgEQMd6KF8OQ9zaxfmFrLWPo2Y2cXZ8Vy87XosM4DN2utANFqyEP7CKdL2YUDmX9G4LbBOr2neteatxksN+ww1hQGW3RxRIJNDkNj5Gt0BgGIZakbZVBMKwJ2bw/fXdIJPAA1KRmrmGx0KjvE0EcfJjSQQJ5Lp2Y0o3CFRs0GKJsrH46kFTP0dcdMl9OmSjMsxaWcQioUeVjy8VpqDUyHXW6bID8PmYze7fbvZdPejYA1zzO+a6WWVINydSDseVuaCKY8NqzPIOPRfoNH9NEmCReUyQ46s2whnZVPB0CssiqjpRUHxpZ47qmhmUjM53hq7wUr3VJiCjB1cmnAGH/aO/tYfHJfjsKgAJbgJWXRwnYG6ixoK1DLvc+C5l4y33hRUIvYbvUYt01aQOvaeIUPXxsMMplHwVFN4HDwKA64HcZtHTRWieIq3PmWT+7flXXu+lHQgJSTdnQzxRWj7l2pOo1fjhNp8KNqWcMHOD1YYpJckPxBoeYZrkH4uvptLdRQjSmzl2ncjs/5JewdHrqJjDwhJuKW1IPec5Cg6A92vc="
  },
  {
    "id": "p_parachoque",
    "code": "PAR",
    "name": "Frente Parachoques PPF",
    "category": "Parachoques",
    "module": "PPF",
    "cmW": 237.9,
    "cmH": 70.7,
    "inKit": true,
    "blob": "t9DtjiesnqLsyihLigWyPhBURyRkusvo+IRdVlIe7JLaAX5+QRfuBL/dk1LShDYEWp6FmuKGB4Z+tpG3Cs9zA4AR7XMWHxy7q+KplyEsNSGv0EHIXHHKmcIlXwl2R+Ox+gF5zFFu8D0w4RqCqB2E3CD2N5SWhrJudokcI4ZRdnQFROuUkyVh2CglKlS8R7D4N1FNOEGK10/ShXkCYvTMmJIeX7AE4dHO/G27cWQBIqD1Q5g9fiYUZeJygfWW03qEGC/uTYvhYps1HNe3vxI2HzLMSE/EtdrbXoVM6uqd/hZmh21o/t7YHoYQOoTrAqUSZRwXnt6GljpGuACErFd8aCAG6VK0yWPHHq7VLngvSYL1n73FgW41IgC0rXuAbBLLAfGDhIL4EFYNMmbRiTT9hzqdSw+QMMboCpZSKH+qodbzrzFAZku8dtp4C+hNzZahxRTdfz7XU4Knn8HgEhtw85zm8CgUagnUbsT54/nPZG90ldJWz9dAW1D21g2i+q92LA41x4eNhe05SSaprFO2tCausYFUIirdyaiCD3+lMNbMkaGFWrgv66AxRf43MdtutWNuywGE5uSeAAcg7Mvv03w3dijqePwyV3NK18ax6SFFH5xAteQTxioIhoiedT72E3ClIIfeKdj6OtwnaIpCR/qV8Xlxl3/m/ZX0DHozjWvhExqzeMGaEvB4Ku150LaC9UhCBoAUdU6U91yJ6Y0We3UXzeVosflKBxaYxMOB1FDcDLAsnPFFgRQUJe7DqsZJGiMY4daoGHOO0X7tcUgYWobEaucKceZzauGA/KUQjImlnSwVkgnQoui29CfHPVShe7T4YATBBP1/UEpoWOdXqTkSxCW2idRrAGn9/oL/5GxUesrfnvIrTqh8ez/ZAAnKqnOdVvvv3+OtQW+SiOmeA1Fs8HD0mvniZRrwdwqhkPlrVAN1LcPu9HeygGEoJ2z8lK4AfdsFsPtBmvR+V244CVfjmJW5cqQgOsKir9VXPjsi24zG/aL6cYU7vO8pkEw98BmSlceHAfJvAkGdD5+kMBESgIw0pdwYOyJdlgdkWXmb/oLnOJv4VTocdcwVQNZRmR9jMi2K7N6xDXlyxYGCPEoxF/Hes5g4YqUtefb/vq96AcvYjxVH+xNw0CGneWy7JF35mbCKdUvME4FmWYgdxdULqehhaiUM/d2xUQoJzY6GYFjLEmDUEK8LY9M7cP++t7oKTMP5iRRYXRzn7DajwGCgNnr0Br2sCKfIDpzpV5YQEOLupBsTTTj4htlMen0MwP7oS1RtZ47oK9JXfMZBB/eRNfkDcLiknwkvdSt2k7+mCQb1MjWKJ07IfgXZfuJ+VflW0+GE2rR8CE5oiJUy7wR4ptmQFCpVI2Sfj7dhA607BvTJTv55GNKQ7VBmzl7x6k/LX37dRAWBcjGrFcGqSZmpHCEtCpGwsaR6YjucD2CBWk/8DM6wCJSy14dVJv8TE6kXrs8c2zrGgIu20ntkwrT33V51Yqjtyd19YQlI7PWgxFkJd7DXnTYsXxFanxylVBOBOUaGD01WeqTBTOw9VREfyekRql99NTXH8TVBVQUJzMeZ8lhKLSvkOqFEcIc1B/vOTvQObdqnkq9WgCWR4smoRH7pPFmLpk5QB1baGpAMVhksluJHuCd+bjWMioVBIgbm3eGSN2lLLgjqfbsXfvI46oL7TL0XnNFfmyxm+i9s6kuzn3+gxzuEA0ueEa3fE55aY2BU7Pf9yW97Tb6oj9szAhO+oGanZR1CK5WK678lB5nCXvNSVn9gsdX+1RFhFll0/UjOqQmGsqOEPSY="
  },
  {
    "id": "p_faros",
    "code": "FAR",
    "name": "Faros Delanteros PPF",
    "category": "Faros y Luces",
    "module": "PPF",
    "cmW": 20.4,
    "cmH": 55.9,
    "inKit": true,
    "blob": "t9DteydoZbxpaNto4L5Rxm98nGgeOhrjjbmLYDoAKb+3577OJO03MNkcTX5PitOY/FBhPUkd7AzXRQR8prX82CbFZfi39e2zF/1FEIj82lYC7Kphi9wrTB3Mu8uvSzj7OVOp+aNyKQDmrtqSYClfe+PW6vmqy2lkMYj96MjkgF1HEBTG1syYsnW4LT/kA762a41IyhYmwpSwyFTvCpr2O4PdY9wMx+1s/IKekmsdAyLi2LdRVzQ727SIr13BdVOfTknHE9t+StdgM/lM9ahkMXlkEx2OGZ8KEkYKP6dBt4IrySchtNCn1dVHVOJHTfL+wIdEeXZgxvTUgVFbItooNKi7o9M+ZCpigxySnxncCqyX4oO15XgJWHsNlwXSezW1WOGr/M52IV887G/bqir9fiC6TRuVmtxuCqpMpX9qvPbzDShMZ8GlvtuMFj5P14uKw/L/QjfGcByr8eTeHy1YXZIZze8PTEEca9i1dvY0KaxA6J2n7S0R/RuahAnIV/ssu8tvQSy/456UolQWFEXJmqRIPevEjLE1VAglIJNkmVcLmA1WopWBrUnR9HjdDWgfUWLcReUmU7d5O8cKDQc6vYE8rhUVKCX8qXjRshwXy9Quh912lApD5+WZx2f/cL0V5fljiD5hXwGt2teO5TK3H8m3r+qt27NppET141D5uyA7TmCgM99y2lIolX2mpAobQyf3oDCSejqcDumsoHtUXRn6Hcv4aqxLIsj4wvtfG0GF1fk7cCF6rtS9+lxZCWDqdoTEcdQWtoTpaRELvvw0nsV1timXysGm026mI/SUA2nqHm/x2JBdRiAg2MRSzUZUGU1at6cnkiUvt8SlpjeBFTa/DIjaMib++cJTcj1XyeZH3RFaGmojzi32+UIRg5y+ZA+pM/iba72lJyZCQ7FTDsc9FnFyyjX1HFd0URjjwumUb0wS6fsSzK2G/0CSErbUJ52VaGsoGvz4s6dwn5vZNWhf2Uj8+D3UgKvJgBWJVLyZVeA7Le9s37Iz+OJHSodhxJITFFAhn5r2NSoBY7q2fO/VQlicLM4MAGtby7TG4Qc4w2AwrJjhNVeTpAbCf13bTbfCfPh1T7hkpdi0EMEloYM/tgoWhTuHqSGNYDzbHj23eGtfQR7kcdzccXpn48p26g9eS36X0h8BISYAld26DRh3Dhms34XtMAcRopjcaJf8xH0KHjjBfgrFDfLpUXlmtt0c24xpCE/X9kfAKIKyNXYOCa6Omr8TTSfanNCzlgh8P311tsux4cdX/HJY5HDGbn6EWg7kwbFuqpo901k2qCLAaxSdSzeD3NUzD1kgbHqGq7nh7z7CVbuBx9txFBhOHJYavfnhxCuzfOCmfMgtEpBEXokz0Hr9gSxXcD64Q+TUNAxbe4Cgz6Qc"
  }
];

function decodeContours16(item, scaleX, scaleY, flipY = true) {
  const bin = atob(item.blob);
  const raw = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    raw[i] = (bin.charCodeAt(i) ^ ((_MASK + i * 29) & 0xff)) & 0xff;
  }
  const view = new DataView(raw.buffer);
  let ptr = 0;
  const ringCount = view.getUint16(ptr, true);
  ptr += 2;
  const rings = [];
  for (let r = 0; r < ringCount; r++) {
    const isHole = raw[ptr++] === 1;
    const pairs = view.getUint16(ptr, true);
    ptr += 2;
    const pts = new Array(pairs);
    let outIdx = 0;
    for (let k = 0; k < pairs; k++) {
      const qx = view.getUint16(ptr, true);
      const qy = view.getUint16(ptr + 2, true);
      ptr += 4;
      const nx = qx / 65535;
      const ny = flipY ? (1 - qy / 65535) : (qy / 65535);
      pts[outIdx++] = [nx * scaleX, ny * scaleY];
    }
    if (pts.length >= 3) rings.push({ isHole, pts });
  }
  return rings;
}

export function getHeroDemoPattern(itemId) {
  const all = [...PPF_ITEMS, ...TINT_ITEMS];
  const item = all.find((x) => x.id === itemId);
  if (!item) return null;
  if (!_HERO_CACHE.has(item)) {
    _HERO_CACHE.set(
      item,
      decodeContours16(item, item.cmW, item.cmH, false).map((r) => r.pts)
    );
  }
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    cmW: item.cmW,
    cmH: item.cmH,
    ringsCm: _HERO_CACHE.get(item),
  };
}

export function getWorkbenchModuleData(mod, stepsPerCm = 400) {
  const cacheKey = `${mod}|${stepsPerCm}`;
  if (_WB_CACHE.has(cacheKey)) return _WB_CACHE.get(cacheKey);

  const isPpf = mod === 'PPF';
  const list = isPpf ? PPF_ITEMS : TINT_ITEMS;
  const meta = isPpf ? PPF_META : TINT_META;
  const result = {
    ...meta,
    pieces: list.map((item) => {
      const widthSteps = Math.round(item.cmW * stepsPerCm);
      const heightSteps = Math.round(item.cmH * stepsPerCm);
      const decoded = decodeContours16(item, widthSteps, heightSteps, true);
      const contours = [];
      const cutouts = [];
      for (const r of decoded) {
        if (r.isHole) {
          cutouts.push({ id: `hole_${cutouts.length + 1}`, enabled: true, points: r.pts });
        } else {
          contours.push(r.pts);
        }
      }
      return {
        id: item.id,
        code: item.code,
        name: item.name,
        category: item.category,
        module: item.module,
        cmW: item.cmW,
        cmH: item.cmH,
        inKit: item.inKit,
        widthSteps,
        heightSteps,
        contours,
        cutouts,
      };
    }),
  };

  _WB_CACHE.set(cacheKey, result);
  return result;
}
