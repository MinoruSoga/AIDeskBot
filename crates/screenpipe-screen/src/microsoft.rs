use anyhow::{anyhow, Result};
use image::{DynamicImage, GenericImageView};
#[cfg(any(target_os = "windows", test))]
use screenpipe_core::Language;

#[cfg(target_os = "windows")]
use windows::{
    core::HSTRING,
    Globalization::Language as WindowsLanguage,
    Graphics::Imaging::{
        BitmapAlphaMode, BitmapDecoder, BitmapInterpolationMode, BitmapPixelFormat,
        BitmapTransform, ColorManagementMode, ExifOrientationMode,
    },
    Media::Ocr::OcrEngine as WindowsOcrEngine,
    Storage::Streams::{DataWriter, InMemoryRandomAccessStream},
};

#[cfg(target_os = "windows")]
pub async fn perform_ocr_windows(
    image: &DynamicImage,
    languages: &[Language],
) -> Result<(String, String, Option<f64>)> {
    use std::io::Cursor;

    // Check image dimensions
    let (width, height) = image.dimensions();
    if width == 0 || height == 0 {
        // Return an empty result instead of panicking
        return Ok(("".to_string(), "[]".to_string(), None));
    }

    let mut buffer = Vec::new();
    image
        .write_to(&mut Cursor::new(&mut buffer), image::ImageFormat::Png)
        .map_err(|e| anyhow::anyhow!("Failed to write image to buffer: {}", e))?;

    let stream = InMemoryRandomAccessStream::new()?;
    let writer = DataWriter::CreateDataWriter(&stream)?;
    writer.WriteBytes(&buffer)?;
    writer.StoreAsync()?.get()?;
    writer.FlushAsync()?.get()?;
    stream.Seek(0)?;

    let decoder =
        BitmapDecoder::CreateWithIdAsync(BitmapDecoder::PngDecoderId()?, &stream)?.get()?;

    // Windows misses much of the small text of ordinary screens. Of made-up words
    // of 12 to 24 pixels it read 58% as they were and 78% at this size; larger
    // pictures took longer and were read no better. Amounts such as 128,000 are
    // read right only half of the time at any size.
    let limit = WindowsOcrEngine::MaxImageDimension()? as f32;
    let scale = (limit / width.max(height) as f32).min(1.5);
    let [width, height] = [width, height].map(|side| ((side as f32 * scale) as u32).max(1));
    let larger = BitmapTransform::new()?;
    larger.SetScaledWidth(width)?;
    larger.SetScaledHeight(height)?;
    larger.SetInterpolationMode(BitmapInterpolationMode::Cubic)?;
    let bitmap = decoder
        .GetSoftwareBitmapTransformedAsync(
            BitmapPixelFormat::Bgra8,
            BitmapAlphaMode::Premultiplied,
            &larger,
            ExifOrientationMode::IgnoreExifOrientation,
            ColorManagementMode::DoNotColorManage,
        )?
        .get()?;

    let (engine, recognizer_language) = create_windows_ocr_engine(languages)?;
    tracing::debug!(
        "windows OCR using recognizer language: {}",
        recognizer_language
    );
    let result = engine.RecognizeAsync(&bitmap)?.get()?;

    let mut lines = Vec::new();
    for line in result.Lines()? {
        let mut words = Vec::new();
        for word in line.Words()? {
            let place = word.BoundingRect()?;
            words.push(Word {
                text: word.Text()?.to_string(),
                left: place.X,
                top: place.Y,
                width: place.Width,
                height: place.Height,
            });
        }
        lines.push(words);
    }
    let (mut full_text, json_output) = text_and_words(&lines, width as f32, height as f32);

    // Fallback if no words were extracted
    if full_text.is_empty() {
        full_text = result.Text()?.to_string();
    }

    Ok((full_text, json_output, Some(1.0)))
}

/// A word as Windows returns it, with its place in the picture in pixels.
#[cfg(any(target_os = "windows", test))]
#[derive(Clone, Debug)]
struct Word {
    text: String,
    left: f32,
    top: f32,
    width: f32,
    height: f32,
}

/// The text of a picture, one line per line of the picture, and its words as
/// JSON in the same form as those of Apple Vision, with places from 0 to 1.
#[cfg(any(target_os = "windows", test))]
fn text_and_words(lines: &[Vec<Word>], width: f32, height: f32) -> (String, String) {
    let lines: Vec<Vec<Word>> = lines
        .iter()
        .map(|line| join_words(line))
        .filter(|line| !line.is_empty())
        .collect();
    let text: Vec<String> = lines
        .iter()
        .map(|line| {
            let words: Vec<&str> = line.iter().map(|word| word.text.as_str()).collect();
            words.join(" ")
        })
        .collect();
    let words: Vec<serde_json::Value> = lines
        .iter()
        .enumerate()
        .flat_map(|(line, words)| {
            words.iter().enumerate().map(move |(number, word)| {
                // Masking and storing read these as strings.
                serde_json::json!({
                    "level": "0",
                    "page_num": "0",
                    "block_num": "0",
                    "par_num": "0",
                    "line_num": (line + 1).to_string(),
                    "word_num": (number + 1).to_string(),
                    "left": (word.left / width).to_string(),
                    "top": (word.top / height).to_string(),
                    "width": (word.width / width).to_string(),
                    "height": (word.height / height).to_string(),
                    "conf": "1.0", // Windows OCR doesn't provide word-level confidence
                    "text": word.text,
                })
            })
        })
        .collect();
    (text.join("\n"), serde_json::Value::from(words).to_string())
}

/// Windows returns each Japanese character, and each narrow digit 1, as a word
/// of its own. This puts the words of a line together that have no space
/// between them in the picture.
#[cfg(any(target_os = "windows", test))]
fn join_words(line: &[Word]) -> Vec<Word> {
    let words = line.iter().filter(|word| !word.text.is_empty());
    let size = 1.08
        * words
            .clone()
            .map(|word| match word.text.chars().all(is_japanese) {
                true => word
                    .height
                    .max(word.width / word.text.chars().count() as f32),
                false => word.height,
            })
            .fold(0.0, f32::max);
    let mut joined: Vec<Word> = Vec::new();
    let mut before: Option<&Word> = None;
    for word in words {
        match joined.last_mut() {
            Some(last) if before.is_some_and(|before| touches(before, word, size)) => {
                let bottom = (last.top + last.height).max(word.top + word.height);
                last.text.push_str(&word.text);
                last.width = word.left + word.width - last.left;
                last.top = last.top.min(word.top);
                last.height = bottom - last.top;
            }
            _ => joined.push(word.clone()),
        }
        before = Some(word);
    }
    joined
        .into_iter()
        .map(|word| Word {
            text: with_right_dashes(&word.text),
            ..word
        })
        .collect()
}

/// True if there is no space between two neighbours in a line of characters of
/// this size.
#[cfg(any(target_os = "windows", test))]
fn touches(a: &Word, b: &Word, size: f32) -> bool {
    let (Some(end), Some(start)) = (a.text.chars().last(), b.text.chars().next()) else {
        return false;
    };
    let in_number = |c: char| c.is_ascii_digit() || "-,./:\u{2032}'".contains(c);
    let single = |word: &Word| word.text.chars().count() == 1;
    let may_join = is_japanese(end)
        || is_japanese(start)
        || (in_number(end)
            && in_number(start)
            // Numbers of several digits are only apart where a space is.
            && (single(a) || single(b) || !end.is_ascii_digit() || !start.is_ascii_digit()));
    // The places are those of the ink. Japanese characters stand in the middle
    // of a square, and a 1 has more room around it than other digits.
    let margin = |c: char, word: &Word| {
        if is_japanese(c) {
            (size - word.width / word.text.chars().count() as f32).max(0.0) / 2.0
        } else if c == '1' {
            0.15 * size
        } else {
            0.0
        }
    };
    let space = b.left - (a.left + a.width) - margin(end, a) - margin(start, b);
    // Seen in Yu Gothic UI and MS UI Gothic: up to 0.18 without a space, except
    // after some narrow characters, and from 0.19 with one.
    may_join && space < 0.185 * size
}

#[cfg(any(target_os = "windows", test))]
fn is_japanese(c: char) -> bool {
    matches!(c, '\u{3000}'..='\u{30ff}' | '\u{3400}'..='\u{4dbf}' | '\u{4e00}'..='\u{9fff}'
        | '\u{f900}'..='\u{faff}' | '\u{ff01}'..='\u{ff60}')
}

/// Windows mixes up the hyphen and the long vowel mark, which look the same.
#[cfg(any(target_os = "windows", test))]
fn with_right_dashes(word: &str) -> String {
    let chars: Vec<char> = word.chars().collect();
    let latin = |c: Option<&char>| c.is_some_and(char::is_ascii_alphanumeric);
    (0..chars.len())
        .map(|n| {
            let (before, after) = (n.checked_sub(1).map(|n| &chars[n]), chars.get(n + 1));
            match chars[n] {
                'ー' if latin(before) && latin(after) => '-',
                '-' if matches!(before, Some('ァ'..='ヺ')) && !latin(after) => 'ー',
                c => c,
            }
        })
        .collect()
}

#[cfg(target_os = "windows")]
fn create_windows_ocr_engine(languages: &[Language]) -> Result<(WindowsOcrEngine, String)> {
    if !languages.is_empty() {
        return create_windows_ocr_engine_for_requested_languages(languages);
    }

    // Japanese when no language is chosen, as on the Mac. It also reads Latin letters.
    if let Ok(Some(engine)) = try_create_windows_ocr_engine_for_tag("ja") {
        return Ok((engine, "ja".to_string()));
    }

    match WindowsOcrEngine::TryCreateFromUserProfileLanguages() {
        Ok(engine) => {
            let tag = recognizer_language_tag(&engine);
            Ok((engine, tag))
        }
        Err(profile_err) => {
            let available_tags = available_windows_ocr_language_tags().unwrap_or_default();
            if available_tags.is_empty() {
                return Err(anyhow!(
                    "Windows OCR unavailable: no OCR recognizer languages are installed. \
                     Install a Windows OCR language pack in Settings > Time & language > Language & region. \
                     User profile engine creation failed: {}",
                    profile_err
                ));
            }

            for tag in &available_tags {
                if let Some(engine) = try_create_windows_ocr_engine_for_tag(tag)? {
                    tracing::debug!(
                        "windows OCR user profile languages did not create an engine; falling back to installed recognizer language: {}",
                        tag
                    );
                    return Ok((engine, tag.clone()));
                }
            }

            Err(anyhow!(
                "Windows OCR unavailable: user profile languages do not match any installed OCR recognizer. \
                 Available Windows OCR recognizer languages: {}. \
                 User profile engine creation failed: {}",
                format_available_tags(&available_tags),
                profile_err
            ))
        }
    }
}

#[cfg(target_os = "windows")]
fn create_windows_ocr_engine_for_requested_languages(
    languages: &[Language],
) -> Result<(WindowsOcrEngine, String)> {
    let available_tags = available_windows_ocr_language_tags().unwrap_or_default();
    let mut attempted_tags: Vec<&'static str> = Vec::new();

    for language in languages {
        for tag in windows_language_tags_for(language) {
            if attempted_tags.contains(&tag) {
                continue;
            }
            attempted_tags.push(tag);

            if let Some(engine) = try_create_windows_ocr_engine_for_tag(tag)? {
                return Ok((engine, tag.to_string()));
            }
        }
    }

    Err(anyhow!(
        "Windows OCR unavailable for requested language(s): {}. \
         Tried Windows language tag(s): {}. \
         Available Windows OCR recognizer languages: {}. \
         Install the matching Windows OCR language pack or pass a language that is available.",
        languages
            .iter()
            .map(ToString::to_string)
            .collect::<Vec<_>>()
            .join(", "),
        attempted_tags.join(", "),
        format_available_tags(&available_tags)
    ))
}

#[cfg(target_os = "windows")]
fn try_create_windows_ocr_engine_for_tag(tag: &str) -> Result<Option<WindowsOcrEngine>> {
    let language_tag = HSTRING::from(tag);
    let language = WindowsLanguage::CreateLanguage(&language_tag)?;
    if !WindowsOcrEngine::IsLanguageSupported(&language)? {
        return Ok(None);
    }

    match WindowsOcrEngine::TryCreateFromLanguage(&language) {
        Ok(engine) => Ok(Some(engine)),
        Err(err) if is_null_ocr_engine_error(&err) => Ok(None),
        Err(err) => Err(anyhow!(
            "failed to create Windows OCR engine for language tag '{}': {}",
            tag,
            err
        )),
    }
}

#[cfg(target_os = "windows")]
fn is_null_ocr_engine_error(err: &windows::core::Error) -> bool {
    // windows-rs reports null WinRT interface results as an Error whose HRESULT
    // is success. Turn that confusing "operation completed successfully" state
    // into a normal "no engine for this language" branch.
    err.code().0 == 0
}

#[cfg(target_os = "windows")]
fn recognizer_language_tag(engine: &WindowsOcrEngine) -> String {
    engine
        .RecognizerLanguage()
        .and_then(|language| language.LanguageTag())
        .map(|tag| tag.to_string())
        .unwrap_or_else(|_| "unknown".to_string())
}

#[cfg(target_os = "windows")]
fn available_windows_ocr_language_tags() -> Result<Vec<String>> {
    let languages = WindowsOcrEngine::AvailableRecognizerLanguages()?;
    let mut tags = Vec::new();
    for language in languages {
        tags.push(language.LanguageTag()?.to_string());
    }
    Ok(tags)
}

#[cfg(any(target_os = "windows", test))]
fn windows_language_tags_for(language: &Language) -> Vec<&'static str> {
    match language {
        Language::English => vec!["en-US", "en"],
        Language::Chinese => vec!["zh-Hans", "zh-CN", "zh-Hans-CN", "zh"],
        Language::German => vec!["de-DE", "de"],
        Language::Spanish => vec!["es-ES", "es-MX", "es"],
        Language::Russian => vec!["ru-RU", "ru"],
        Language::Korean => vec!["ko-KR", "ko"],
        Language::French => vec!["fr-FR", "fr-CA", "fr"],
        Language::Japanese => vec!["ja-JP", "ja"],
        Language::Portuguese => vec!["pt-BR", "pt-PT", "pt"],
        Language::Turkish => vec!["tr-TR", "tr"],
        Language::Polish => vec!["pl-PL", "pl"],
        Language::Dutch => vec!["nl-NL", "nl"],
        Language::Arabic => vec!["ar-SA", "ar"],
        Language::Swedish => vec!["sv-SE", "sv"],
        Language::Italian => vec!["it-IT", "it"],
        Language::Hindi => vec!["hi-IN", "hi"],
        Language::Vietnamese => vec!["vi-VN", "vi"],
        Language::Finnish => vec!["fi-FI", "fi"],
        Language::Hebrew => vec!["he-IL", "he"],
        Language::Ukrainian => vec!["uk-UA", "uk"],
        Language::Greek => vec!["el-GR", "el"],
        Language::Czech => vec!["cs-CZ", "cs"],
        Language::Romanian => vec!["ro-RO", "ro"],
        Language::Danish => vec!["da-DK", "da"],
        Language::Hungarian => vec!["hu-HU", "hu"],
        Language::Norwegian => vec!["nb-NO", "nn-NO", "no"],
        Language::Thai => vec!["th-TH", "th"],
        Language::Bulgarian => vec!["bg-BG", "bg"],
        Language::Lithuanian => vec!["lt-LT", "lt"],
        Language::Latvian => vec!["lv-LV", "lv"],
        Language::Serbian => vec!["sr-Cyrl-RS", "sr-Latn-RS", "sr"],
        Language::Slovenian => vec!["sl-SI", "sl"],
        Language::Estonian => vec!["et-EE", "et"],
        Language::Croatian => vec!["hr-HR", "hr"],
        _ => vec![language.as_lang_code()],
    }
}

#[cfg(target_os = "windows")]
fn format_available_tags(tags: &[String]) -> String {
    if tags.is_empty() {
        "none".to_string()
    } else {
        tags.join(", ")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_language_tags_include_chinese_simplified_candidates() {
        let tags = windows_language_tags_for(&Language::Chinese);
        assert_eq!(tags[0], "zh-Hans");
        assert!(tags.contains(&"zh-CN"));
        assert!(tags.contains(&"zh"));
    }

    #[test]
    fn windows_language_tags_include_english_fallback() {
        let tags = windows_language_tags_for(&Language::English);
        assert_eq!(tags, vec!["en-US", "en"]);
    }

    #[test]
    fn windows_language_tags_default_to_core_lang_code() {
        let tags = windows_language_tags_for(&Language::Catalan);
        assert_eq!(tags, vec!["ca"]);
    }

    /// Words as Windows returned them for made-up pictures: `text@left,top,width,height`.
    fn line(words: &str) -> Vec<Word> {
        let word = |word: &str| {
            let (text, place) = word.rsplit_once('@').unwrap();
            let place: Vec<f32> = place.split(',').map(|n| n.parse().unwrap()).collect();
            Word {
                text: text.to_string(),
                left: place[0],
                top: place[1],
                width: place[2],
                height: place[3],
            }
        };
        words.split(" | ").map(word).collect()
    }

    fn text(words: &str) -> String {
        text_and_words(&[line(words)], 1800.0, 840.0).0
    }

    #[test]
    fn japanese_characters_become_words() {
        for (words, expected) in [
            ("カ@63,47,29,32 | ー@99,61,31,5 | ド@143,47,24,33 | 番@171,46,35,35 | 号@209,48,34,33", "カード番号"),
            ("差@1901,678,34,34 | し@1944,680,25,31 | 戻@1973,680,35,33 | し@2018,680,25,31", "差し戻し"),
            ("支@627,63,11,11 | 払@639,63,11,11 | 済@651,63,11,11 | み@663,64,10,10", "支払済み"),
            ("毎@29,414,22,22 | 月@55,416,17,20 | 末@79,414,22,22 | に@104,416,15,19 | 請@122,414,22,22 | 求@148,414,21,22 | 書@172,414,22,22 | を@197,415,16,20 | 作@215,414,22,22 | 成@240,414,22,22 | し@267,415,13,20 | て@282,416,16,19 | 、@300,430,7,6 | 取@317,416,23,20 | 引@343,414,19,22 | 先@367,414,22,22 | へ@391,418,18,15 | 送@411,414,22,21 | り@438,415,11,20 | ま@453,415,15,20 | す@470,415,18,20 | 。@490,429,8,7", "毎月末に請求書を作成して、取引先へ送ります。"),
        ] {
            assert_eq!(text(words), expected);
        }
    }

    #[test]
    fn a_space_between_japanese_words_stays() {
        for words in [
            "試@841,407,36,34 | 験@877,407,36,34 | 太@924,407,35,34 | 郎@961,407,34,34",
            "試@437,126,23,22 | 験@461,126,23,22 | 太@492,126,22,21 | 郎@516,126,22,22",
            "試@327,90,17,17 | 験@345,90,17,17 | 太@368,90,17,17 | 郎@386,90,16,17",
        ] {
            assert_eq!(text(words), "試験 太郎");
        }
    }

    #[test]
    fn numbers_and_letters_join_the_japanese_around_them() {
        for (words, expected) in [
            ("1@846,220,6,17 | 2@857,221,10,16 | 月@871,219,17,20 | 24@894,220,23,17 | 日@922,220,15,18", "12月24日"),
            ("2027@939,164,34,13 | 年@976,162,17,17 | 1@995,164,3,13 | 月@1004,163,13,16 | 31@1021,164,13,13 | 日@1042,163,11,16", "2027年1月31日"),
            ("PDF@846,321,39,17 | を@888,319,16,20 | 保@907,318,22,22 | 存@931,318,22,22", "PDFを保存"),
        ] {
            assert_eq!(text(words), expected);
        }
    }

    /// Windows cuts off each narrow digit 1.
    #[test]
    fn digits_become_the_groups_of_the_number() {
        for (words, expected) in [
            ("4111@436,225,48,17 | 1@497,225,7,17 | 1@510,225,7,17 | 1@523,225,7,17 | 1@536,225,7,17 | 1@556,225,7,17 | 1@569,225,7,17 | 1@582,225,7,17 | 1@595,225,7,17 | 1@615,225,7,17 | 1@628,225,7,17 | 1@641,225,7,17 | 1@654,225,7,17", "4111 1111 1111 1111"),
            ("41@327,164,13,13 | 1@346,164,3,13 | 1@355,164,3,13 | 1@369,164,3,13 | 1@378,164,3,13 | 1@387,164,3,13 | 1@396,164,3,13 | 1@410,164,3,13 | 1@419,164,3,13 | 1@428,164,3,13 | 1@437,164,3,13 | 1@451,164,3,13 | 1@460,164,3,13 | 1@469,164,3,13 | 1@478,164,3,13", "4111 1111 1111 1111"),
            ("4111@842,49,71,29 | 1111@928,49,64,29 | 1111@1007,49,65,29 | 1111@1087,49,64,29", "4111 1111 1111 1111"),
            ("1234@842,288,86,31 | 5678@940,288,90,31 | 9018@1043,288,87,31", "1234 5678 9018"),
            ("1@1254,28,6,17 | 28@1266,29,22,16 | ,@1290,43,3,4 | 000@1295,28,34,17", "128,000"),
        ] {
            assert_eq!(text(words), expected);
        }
    }

    #[test]
    fn a_hyphen_and_a_long_vowel_are_told_apart() {
        for (words, expected) in [
            ("電@846,122,21,21 | 話@869,122,22,21 | 03@900,124,22,17 | ー@923,132,12,2 | 1234@937,124,46,17 | ー@984,132,11,2 | 5678@996,125,46,16", "電話 03-1234-5678"),
            ("INV@438,33,37,17 | ー@476,43,7,1 | 2026@486,33,50,17 | ー@538,43,7,1 | 0042@548,33,50,17", "INV-2026-0042"),
            ("メ@940,239,11,15 | -@953,246,10,1 | ル@965,239,14,15 | を@980,238,12,16 | 送@994,238,17,16 | 信@1012,238,17,16 | す@1031,239,13,15 | る@1046,239,12,14", "メールを送信する"),
        ] {
            assert_eq!(text(words), expected);
        }
    }

    /// Prints what Windows returns for the pictures of a folder, enlarged in several ways.
    #[cfg(target_os = "windows")]
    #[test]
    #[ignore]
    fn measure() {
        use image::imageops::FilterType;
        let engine = create_windows_ocr_engine(&[]).unwrap().0;
        let read = |image: &DynamicImage, scale: f32, mode: Option<BitmapInterpolationMode>| {
            let mut png = Vec::new();
            image
                .write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)
                .unwrap();
            let stream = InMemoryRandomAccessStream::new().unwrap();
            let writer = DataWriter::CreateDataWriter(&stream).unwrap();
            writer.WriteBytes(&png).unwrap();
            writer.StoreAsync().unwrap().get().unwrap();
            stream.Seek(0).unwrap();
            let id = BitmapDecoder::PngDecoderId().unwrap();
            let decoder = BitmapDecoder::CreateWithIdAsync(id, &stream)
                .unwrap()
                .get()
                .unwrap();
            let larger = BitmapTransform::new().unwrap();
            let (width, height) = image.dimensions();
            larger
                .SetScaledWidth((width as f32 * scale) as u32)
                .unwrap();
            larger
                .SetScaledHeight((height as f32 * scale) as u32)
                .unwrap();
            if let Some(mode) = mode {
                larger.SetInterpolationMode(mode).unwrap();
            }
            let bitmap = decoder
                .GetSoftwareBitmapTransformedAsync(
                    BitmapPixelFormat::Bgra8,
                    BitmapAlphaMode::Premultiplied,
                    &larger,
                    ExifOrientationMode::IgnoreExifOrientation,
                    ColorManagementMode::DoNotColorManage,
                )
                .unwrap()
                .get()
                .unwrap();
            let result = engine.RecognizeAsync(&bitmap).unwrap().get().unwrap();
            for line in result.Lines().unwrap() {
                let words: Vec<String> = line
                    .Words()
                    .unwrap()
                    .into_iter()
                    .map(|word| {
                        let r = word.BoundingRect().unwrap();
                        let text = word.Text().unwrap();
                        format!(
                            "{text}@{:.1},{:.1},{:.1},{:.1}",
                            r.X, r.Y, r.Width, r.Height
                        )
                    })
                    .collect();
                println!("  {}", words.join(" | "));
            }
        };
        let mut files: Vec<_> = std::fs::read_dir(std::env::var("PICTURES").unwrap())
            .unwrap()
            .map(|file| file.unwrap().path())
            .collect();
        files.sort();
        for file in files {
            let image = image::open(&file).unwrap();
            let name = file.file_stem().unwrap().to_string_lossy().into_owned();
            let (width, height) = image.dimensions();
            let show = |how: &str, start: std::time::Instant| {
                println!("END\t{name}\t{how}\t{}", start.elapsed().as_millis())
            };
            let now = std::time::Instant::now;
            for (how, scale, mode) in [
                ("x1", 1.0, None),
                ("linear1.5", 1.5, Some(BitmapInterpolationMode::Linear)),
                ("cubic1.5", 1.5, Some(BitmapInterpolationMode::Cubic)),
                ("fant1.5", 1.5, Some(BitmapInterpolationMode::Fant)),
                ("cubic2", 2.0, Some(BitmapInterpolationMode::Cubic)),
                ("fant2", 2.0, Some(BitmapInterpolationMode::Fant)),
            ] {
                let start = now();
                read(&image, scale, mode);
                show(how, start);
            }
            for (how, scale, filter) in [
                ("triangle1.5", 1.5, FilterType::Triangle),
                ("catmull1.5", 1.5, FilterType::CatmullRom),
                ("lanczos1.5", 1.5, FilterType::Lanczos3),
                ("catmull2", 2.0, FilterType::CatmullRom),
            ] {
                let start = now();
                let size = |side: u32| (side as f32 * scale) as u32;
                read(
                    &image.resize_exact(size(width), size(height), filter),
                    1.0,
                    None,
                );
                show(how, start);
            }
        }
    }

    /// Made-up text of 16 pixels, drawn by Windows. Needs its Japanese recognizer,
    /// which finds about 16 of these words when the picture is not enlarged.
    #[cfg(target_os = "windows")]
    #[tokio::test]
    async fn small_text_is_read() {
        let picture = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/tests/testing_OCR_windows_small_text.png"
        );
        let words = [
            "請求書番号",
            "INV-2026-0042",
            "株式会社見本商事",
            "128,000円",
            "担当部署",
            "試験 太郎",
            "03-1234-5678",
            "支払済み",
            "カード番号",
            "4111 1111 1111 1111",
            "12月24日",
            "2027年1月31日",
            "見積一覧",
            "Excelで開く",
            "PDFを保存",
            "メールを送信する",
            "振込先口座",
            "確認待ち",
            "経理課",
            "差し戻し",
            "得意先コード",
            "納品書",
            "消費税",
            "904,750円",
            "勤怠管理",
            "有給休暇申請",
            "交通費精算",
            "承認する",
        ];

        let (text, _, _) = perform_ocr_windows(&image::open(picture).unwrap(), &[])
            .await
            .unwrap();

        let missed: Vec<_> = words.iter().filter(|word| !text.contains(**word)).collect();
        assert!(missed.len() <= 4, "{missed:?} not found in {text}");
    }

    #[test]
    fn other_words_stay_as_windows_returned_them() {
        assert_eq!(
            text("Open@10,10,40,12 | the@53,10,24,12 | file@80,10,26,12"),
            "Open the file"
        );
    }

    #[test]
    fn lines_and_the_places_of_words_are_kept() {
        let lines = [
            line("担@60,40,34,40 | 当@100,42,30,42"),
            vec![],
            line("PDF@600,420,60,21"),
        ];

        let (text, words) = text_and_words(&lines, 600.0, 420.0);

        assert_eq!(text, "担当\nPDF");
        // Everything is a string: masking leaves out words it cannot read.
        let words: Vec<std::collections::HashMap<String, String>> =
            serde_json::from_str(&words).unwrap();
        let place = |n: usize| {
            ["line_num", "word_num", "left", "top", "width", "height"]
                .map(|key| words[n][key].as_str())
        };
        assert_eq!(words.len(), 2);
        assert_eq!(words[0]["text"], "担当");
        assert_eq!(
            place(0),
            ["1", "1", "0.1", "0.0952381", "0.11666667", "0.104761906"]
        );
        assert_eq!(place(1), ["2", "1", "1", "1", "0.1", "0.05"]);
    }
}
