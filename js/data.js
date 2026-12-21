/*
 * САМПОРАБ — данные премии.
 * ------------------------------------------------------------------
 * Здесь живут номинации, участники, медиа, ссылки и настройки голосования.
 *
 * Поля участника:
 *   id    — уникальный идентификатор (латиница, цифры, _ и -). Используется в счётчиках голосов.
 *   name  — имя на карточке и в результатах.
 *   tag   — подпись под именем (необязательно).
 *   photo — путь к фото (необязательно). Если нет — рисуется медальон с инициалами.
 *   fit   — как вписывать фото-обложку: 'contain' (по умолчанию) или 'cover'.
 *   media — видео или аудио (необязательно):
 *           { type: 'video' | 'audio', src, poster, title, duration }
 *   clip  — видеоклип к треку (необязательно, тот же формат, что и media):
 *           { type: 'video', src, poster, title, duration }
 *
 * Голоса считаются через Abacus (https://abacus.jasoncameron.dev):
 *   +1 голос  -> /hit/{namespace}/add--{номинация}--{участник}
 *   -1 голос  -> /hit/{namespace}/rem--{номинация}--{участник}
 * Итог по участнику = add - rem. Считать и смотреть результаты: admin.html.
 */
window.SLAY_DATA = {
  brand: 'САМПОРАБ',
  year: 2026,
  storageKey: 'slay-svoya-votes-v2',

  links: {
    // Наш телеграм-канал:
    telegram: 'https://t.me/samporab',
    // Если вставить ссылку на покупку билетов, кнопка «Купить билет» откроет её.
    // Пока поле пустое — открывается окошко-заглушка.
    ticketUrl: ''
  },

  // Настройки подсчёта голосов (Abacus: integer as a service, без регистрации).
  voting: {
    provider: 'abacus',
    baseUrl: 'https://abacus.jasoncameron.dev',
    namespace: 'slay-svoya-samporab-2026'
  },

  // Страница администратора: admin.html
  admin: {
    // SHA-256 от кода доступа. Код по умолчанию: samporab2026
    passHash: '29846e6d8066f1e5cfedd66d54bf78603fa3b250cc0878127966ee62c31f64ba',
    autoRefreshMs: 120000
  },

  nominations: [
    {
      id: 'king',
      title: 'SAMPORAB KING',
      description: 'Главный король САМПОРАБА: тот, кто забирает внимание, вайб и уважение всего комьюнити.',
      icon: 'assets/img/icons/king.png',
      featured: true,
      candidates: [
        { id: 'andryukha', name: 'Андрюха', tag: 'Король САМПОРАБА', photo: 'assets/candidates/andryukha.webp' },
        { id: 'vanek', name: 'Ванек', tag: 'Король САМПОРАБА', photo: 'assets/candidates/vanek.webp' },
        { id: 'denchik', name: 'Денчик', tag: 'Король САМПОРАБА', photo: 'assets/candidates/denchik.webp' },
        { id: 'kiryuha', name: 'Кирюха', tag: 'Король САМПОРАБА', photo: 'assets/candidates/kiryuha.webp' },
        { id: 'masik', name: 'Масик', tag: 'Король САМПОРАБА', photo: 'assets/candidates/masik.webp' },
        { id: 'frey', name: 'Фрей', tag: 'Король САМПОРАБА', photo: 'assets/candidates/frey.webp' },
        { id: 'shkolnik', name: 'Школьник (ayatosi)', tag: 'Король САМПОРАБА', photo: 'assets/candidates/shkolnik.webp' },
        { id: 'waysti', name: 'Вэсти', tag: 'Король САМПОРАБА', photo: 'assets/candidates/waysti.webp' }
      ]
    },
    {
      id: 'queen',
      title: 'SAMPORAB QUEEN',
      description: 'Первая леди САМПОРАБА: харизма, стиль и армия фанатов, ради которых хочется заходить снова.',
      icon: 'assets/img/icons/queen.png',
      featured: true,
      candidates: [
        { id: 'viktoriya', name: 'Виктория', tag: 'Королева САМПОРАБА', photo: 'assets/candidates/viktoriya.webp?v=2' }
      ]
    },
    {
      id: 'dota',
      title: 'ЛУЧШИЙ ДОТА 2 ИГРОК',
      description: 'Игрок, который тащит катки, читает драфт и делает самые громкие мувы на карте.',
      icon: 'assets/img/icons/dota.png',
      candidates: [
        { id: 'kiryuha', name: 'Кирюха', tag: 'Игрок Dota 2', photo: 'assets/candidates/kiryuha.webp' },
        { id: 'masik', name: 'Масик', tag: 'Игрок Dota 2', photo: 'assets/candidates/masik.webp' },
        { id: 'frey', name: 'Фрей', tag: 'Игрок Dota 2', photo: 'assets/candidates/frey.webp' },
        { id: 'shkolnik', name: 'Школьник (ayatosi)', tag: 'Игрок Dota 2', photo: 'assets/candidates/shkolnik.webp' },
        { id: 'vanek', name: 'Ванек', tag: 'Игрок Dota 2', photo: 'assets/candidates/vanek.webp' }
      ]
    },
    {
      id: 'project',
      title: 'ПРОЕКТ ГОДА САМПОРАБ',
      description: 'Самый заметный проект сообщества: ивент, шоу или движ, который запомнился всем.',
      icon: 'assets/img/icons/project.png',
      candidates: [
        {
          id: 'luminia',
          name: 'Luminia',
          tag: 'Проект сообщества',
          photo: 'assets/candidates/luminia.webp',
          fit: 'contain'
        },
        {
          id: 'snail',
          name: 'Появление улитки Денчика',
          tag: 'Проект сообщества',
          photo: 'assets/candidates/snail.webp',
          fit: 'cover'
        }
      ]
    },
    {
      id: 'breakthrough',
      title: 'ПРОРЫВ ГОДА',
      description: 'Тот, кто за год вырос громче всех, выбился из тени и заявил о себе в полный голос.',
      icon: 'assets/img/icons/breakthrough.png',
      candidates: [
        { id: 'shkolnik', name: 'Школьник (ayatosi)', tag: 'Прорыв года', photo: 'assets/candidates/shkolnik.webp' }
      ]
    },
    {
      id: 'pair',
      title: 'ПАРА ГОДА',
      description: 'Дуэт, который смотрится и работает вместе лучше всех: две половинки одного вайба.',
      icon: 'assets/img/icons/pair.png',
      candidates: [
        { id: 'viktoriya-frey', name: 'Виктория и Фрей', tag: 'Пара года', photo: 'assets/candidates/viktoriya-frey.webp' },
        { id: 'denchik-shpits', name: 'Денчик и Шпиц', tag: 'Пара года', photo: 'assets/candidates/denchik-shpits.webp' }
      ]
    },
    {
      id: 'meme',
      title: 'ЧЕЛОВЕК МЕМ ГОДА',
      description: 'Персонаж, чьи шутки и моменты разлетелись на цитаты и мемы быстрее всех.',
      icon: 'assets/img/icons/meme.png',
      candidates: [
        { id: 'andryukha', name: 'Андрюха', tag: 'Человек-мем', photo: 'assets/candidates/andryukha.webp' },
        { id: 'vanek', name: 'Ванек', tag: 'Человек-мем', photo: 'assets/candidates/vanek.webp' },
        { id: 'denchik', name: 'Денчик', tag: 'Человек-мем', photo: 'assets/candidates/denchik.webp' },
        { id: 'kiryuha', name: 'Кирюха', tag: 'Человек-мем', photo: 'assets/candidates/kiryuha.webp' },
        { id: 'masik', name: 'Масик', tag: 'Человек-мем', photo: 'assets/candidates/masik.webp' },
        { id: 'frey', name: 'Фрей', tag: 'Человек-мем', photo: 'assets/candidates/frey.webp' },
        { id: 'shkolnik', name: 'Школьник (ayatosi)', tag: 'Человек-мем', photo: 'assets/candidates/shkolnik.webp' },
        { id: 'waysti', name: 'Вэсти', tag: 'Человек-мем', photo: 'assets/candidates/waysti.webp' }
      ]
    },
    {
      id: 'track',
      title: 'ТРЕК ГОДА',
      description: 'Композиция, которая стала саундтреком года и до сих пор играет у всех в голове. Нажми на обложку — трек или клип откроется в плеере.',
      icon: 'assets/img/icons/track.png',
      candidates: [
        {
          id: 'diss-shpits',
          name: 'Дисс на Шпица',
          tag: 'Кирюха · 1:57',
          media: {
            type: 'audio',
            src: 'assets/media/tracks/diss-na-shpitsa.mp3',
            poster: 'assets/candidates/track-diss.webp',
            title: 'Кирюха — ДИСС НА ШПИЦА С НЕМЫТОЙ ЖОПОЙ',
            duration: '1:57'
          }
        },
        {
          id: 'goy-team',
          name: 'Goy Team',
          tag: 'Кирюха пират · 2:37',
          media: {
            type: 'audio',
            src: 'assets/media/tracks/goy-team.mp3',
            poster: 'assets/candidates/track-goy-team.webp',
            title: 'Кирюха пират — Goy team',
            duration: '2:37'
          },
          clip: {
            type: 'video',
            src: 'assets/media/tracks/goy-team-clip.mp4',
            poster: 'assets/candidates/poster-goy-team-clip.webp',
            title: 'Кирюха пират — Goy Team (клип)',
            duration: '2:40'
          }
        }
      ]
    },
    {
      id: 'courier',
      title: 'ЛУЧШИЙ КУРЬЕР ГОДА',
      description: 'Самый быстрый, надёжный и легендарный доставщик САМПОРАБА.',
      icon: 'assets/img/icons/courier.png',
      candidates: [
        { id: 'bobrovskiy', name: 'Бобровский', tag: 'Курьер года', photo: 'assets/candidates/bobrovskiy.webp' },
        { id: 'kiryuha', name: 'Кирюха', tag: 'Курьер года', photo: 'assets/candidates/kiryuha.webp' }
      ]
    },
    {
      id: 'zavoz',
      title: 'ЗАВОЗ ГОДА',
      description: 'Самый эпичный завоз года: момент, который обсуждали все и который нельзя забыть. Нажми на обложку — видео откроется в плеере.',
      icon: 'assets/img/icons/zavoz.png',
      candidates: [
        {
          id: 'andryukha-sport',
          name: 'Андрюха занимается спортом',
          tag: 'Завоз года · 0:28',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/andryukha-sport.mp4',
            poster: 'assets/candidates/poster-andryukha-sport.webp',
            title: 'Андрюха занимается спортом',
            duration: '0:28'
          }
        },
        {
          id: 'andryukha-perdit',
          name: 'Андрюха пердит',
          tag: 'Завоз года · 0:35',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/andryukha-perdit.mp4',
            poster: 'assets/candidates/poster-andryukha-perdit.webp',
            title: 'Андрюха пердит',
            duration: '0:35'
          }
        },
        {
          id: 'viktoriya-dog',
          name: 'Довели Викторию до срыва',
          tag: 'Завоз года · 0:26',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/viktoriya-dog.mp4',
            poster: 'assets/candidates/poster-viktoriya-dog.webp',
            title: 'Довели Викторию до срыва (видео с собакой)',
            duration: '0:26'
          }
        },
        {
          id: 'zhuk-phone-prank',
          name: 'Жук телифон пранк',
          tag: 'Завоз года · 0:33',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/zhuk-phone-prank.mp4',
            poster: 'assets/candidates/poster-zhuk-phone-prank.webp',
            title: 'ЖУК ТЕЛИФОН ПРАНК (баг мипо)',
            duration: '0:33'
          }
        },
        {
          id: 'viktoriya-andryukha',
          name: 'Конфликт Вэсти с Андрюхой',
          tag: 'Завоз года · 0:34',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/viktoriya-andryukha.mp4',
            poster: 'assets/candidates/poster-viktoriya-andryukha.webp',
            title: 'Конфликт Вэсти с Андрюхой',
            duration: '0:34'
          }
        },
        {
          id: 'frey-heels',
          name: 'Пьяный Фрей хлопает пятками',
          tag: 'Завоз года · 0:11',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/frey-heels.mp4',
            poster: 'assets/candidates/poster-frey-heels.webp',
            title: 'Пьяный Фрей хлопает пятками',
            duration: '0:11'
          }
        },
        {
          id: 'repchi',
          name: 'Твои репчи тебе на плечи',
          tag: 'Завоз года · 0:12',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/repchi.mp4',
            poster: 'assets/candidates/poster-repchi.webp',
            title: 'Твои репчи тебе на плечи',
            duration: '0:12'
          }
        },
        {
          id: 'frey-underpants',
          name: 'Труселя Фрея',
          tag: 'Завоз года · 0:10',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/frey-underpants.mp4',
            poster: 'assets/candidates/poster-frey-underpants.webp',
            title: 'Труселя Фрея',
            duration: '0:10'
          }
        },
        {
          id: 'frey-kiryuha-crazy',
          name: 'Фрей и Кирюха сошли с ума',
          tag: 'Завоз года · 0:30',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/frey-kiryuha-crazy.mp4',
            poster: 'assets/candidates/poster-frey-kiryuha-crazy.webp',
            title: 'Фрей и Кирюха сошли с ума',
            duration: '0:30'
          }
        },
        {
          id: 'masik-aeon-disk',
          name: 'Масик сделал Аеон Диск и предметы без кд',
          tag: 'Завоз года · 0:21',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/masik-aeon-disk.mp4',
            poster: 'assets/candidates/poster-masik-aeon-disk.webp',
            title: 'Масик сделал Аеон Диск и предметы без кд',
            duration: '0:21'
          }
        },
        {
          id: 'shkolnik-rage',
          name: 'Рейдж Школьника и 4 члена',
          tag: 'Завоз года · 0:30',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/shkolnik-rage.mp4',
            poster: 'assets/candidates/poster-shkolnik-rage.webp',
            title: 'Рейдж Школьника и 4 члена',
            duration: '0:30'
          }
        },
        {
          id: 'shkolnik-kunku',
          name: 'Школьник любит куньку',
          tag: 'Завоз года · 0:17',
          media: {
            type: 'video',
            src: 'assets/media/zavoz/shkolnik-kunku.mp4',
            poster: 'assets/candidates/poster-shkolnik-kunku.webp',
            title: 'Школьник любит куньку',
            duration: '0:17'
          }
        }
      ]
    }
  ]
};
