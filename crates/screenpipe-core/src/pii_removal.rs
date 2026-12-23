use lazy_static::lazy_static;
use regex::{Captures, Match, Regex, RegexSet};
use serde::{Deserialize, Serialize};
use std::borrow::Cow;
use std::cmp::Reverse;
use std::collections::HashMap;
use std::ops::Range;

const JAPANESE_PHONE: &str = r"\+81[- ]?(?:\(0\)|0)?[- ]?\d{1,4}[- ]?\d{1,4}[- ]?\d{4}(?-u:\b)|(?:\(|(?-u:\b))0(?:[5789]0[- ()]{0,2}\d{4}[- ()]{0,2}\d{4}|(?:120|570)[- ]\d{3}[- ]\d{3}|(?:\d[- ()]{1,2}\d{4}|\d{2}[- ()]{1,2}\d{3}|\d{3}[- ()]{1,2}\d{2,3}|\d{4}[- ()]{1,2}\d)[- ()]{1,2}\d{4})(?-u:\b)";

lazy_static! {
    // `\b` is Unicode-aware and sees no boundary between Japanese and ASCII, so
    // the patterns use ASCII boundaries.
    static ref PII_PATTERNS: Vec<(Regex, &'static str)> = vec![
        // Financial
        (Regex::new(r"(?-u:\b)(?:\d{4}[-\s]?){3}\d{4}(?-u:\b)").unwrap(), "CREDIT_CARD"),

        // Government IDs
        (Regex::new(r"(?-u:\b)\d{3}-\d{2}-\d{4}(?-u:\b)").unwrap(), "SSN"),

        // Contact info
        (Regex::new(r"(?-u:\b)[A-Za-z0-9._%+-]+(?:@|%40)[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}(?-u:\b)").unwrap(), "EMAIL"),

        // Japanese phone numbers: 090-1234-5678, 03(1234)5678, 0120-123-456, +81 90-1234-5678.
        // Only mobile and IP numbers are matched without separators (#2340).
        (Regex::new(JAPANESE_PHONE).unwrap(), "PHONE"),

        // Phone numbers - require formatting to distinguish from numeric IDs (#2340):
        // +1-234-567-8901, (234) 567-8901, 234-567-8901, 234.567.8901, +12345678901
        // Must have at least one of: country code (+), parenthesized area code, or separators
        // Bare digit sequences like "215805592" or "2345678901" are NOT matched (likely IDs)
        (Regex::new(r"\+\d{1,3}[-.\s]?\(?[2-9]\d{2}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\(?[2-9]\d{2}\)[-.\s]?\d{3}[-.\s]?\d{4}|[2-9]\d{2}[-.\s]\d{3}[-.\s]\d{4}").unwrap(), "PHONE"),

        // IP addresses (IPv4)
        (Regex::new(r"(?-u:\b)(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(?-u:\b)").unwrap(), "IP_ADDRESS"),

        // JWT tokens (commonly used by Supabase, Auth0, etc.)
        // Format: base64.base64.base64 starting with eyJ (base64 of '{"')
        (Regex::new(r"(?-u:\b)eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+").unwrap(), "JWT_TOKEN"),

        // Private keys (SSH, RSA, PGP, etc.)
        (Regex::new(r"-----BEGIN[A-Z\s]+PRIVATE KEY-----").unwrap(), "PRIVATE_KEY"),
        (Regex::new(r"-----BEGIN[A-Z\s]+SECRET-----").unwrap(), "PRIVATE_KEY"),

        // Database connection strings with embedded credentials
        // postgres://user:password@host, mysql://user:pass@host, mongodb+srv://user:pass@host
        (Regex::new(r"(?i)(?:postgres|postgresql|mysql|mariadb|mongodb|mongodb\+srv|redis|rediss|amqp|amqps)://[^:]+:[^@]+@[^\s]+").unwrap(), "CONNECTION_STRING"),

        // Generic URL with credentials (user:pass@host pattern)
        (Regex::new(r"[a-z][a-z0-9+.-]*://[^:]+:[^@]+@[^\s]+").unwrap(), "URL_WITH_CREDENTIALS"),

        // Stripe keys and secrets (sk_live_, sk_test_, pk_live_, pk_test_, whsec_, rk_live_, rk_test_)
        (Regex::new(r"(?-u:\b)(?:sk_live|sk_test|pk_live|pk_test|whsec|rk_live|rk_test)_[A-Za-z0-9]{10,}").unwrap(), "STRIPE_KEY"),

        // Anthropic API keys (sk-ant-api03-..., sk-ant-admin01-...). The
        // user-visible reveal pane on platform.claude.com/settings/keys
        // shows the full secret in plaintext — common screenpipe failure
        // surface. Note hyphen separator (NOT underscore like Stripe).
        (Regex::new(r"(?-u:\b)sk-ant-(?:api|admin)\d{2}-[A-Za-z0-9_-]{40,}").unwrap(), "ANTHROPIC_KEY"),

        // OpenAI API keys (sk-..., sk-proj-...). Modern OpenAI keys are
        // base58-shaped; legacy format kept for back-compat.
        (Regex::new(r"(?-u:\b)sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{40,}(?-u:\b)").unwrap(), "OPENAI_KEY"),

        // Google API keys / Cloud / GenerativeAI. Fixed-length 39 chars.
        (Regex::new(r"(?-u:\b)AIza[A-Za-z0-9_-]{35}(?-u:\b)").unwrap(), "GOOGLE_API_KEY"),

        // Hugging Face access tokens (hf_..., 37 chars total).
        (Regex::new(r"(?-u:\b)hf_[A-Za-z0-9]{34}(?-u:\b)").unwrap(), "HUGGINGFACE_TOKEN"),

        // GitHub modern PAT/OAuth/server/user tokens (ghp_, gho_, ghu_,
        // ghs_, ghr_) — 36-40 chars. Existing legacy 40-hex SHA path
        // doesn't catch these.
        (Regex::new(r"(?-u:\b)gh[pousr]_[A-Za-z0-9]{36,40}(?-u:\b)").unwrap(), "GITHUB_TOKEN"),

        // Cloudflare API tokens (40 base64-url chars after "v1.0-").
        (Regex::new(r"(?-u:\b)v1\.0-[A-Za-z0-9_-]{40,}(?-u:\b)").unwrap(), "CLOUDFLARE_TOKEN"),

        // Supabase keys (sb_publishable_, sb_secret_, service_role key patterns)
        (Regex::new(r"(?-u:\b)sb_(?:publishable|secret)_[A-Za-z0-9_-]{5,}").unwrap(), "SUPABASE_KEY"),

        // Slack tokens (xoxb-, xoxp-, xoxe-, xoxa-, xoxs-, xapp-)
        (Regex::new(r"(?-u:\b)(?:xoxb|xoxp|xoxe|xoxa|xoxs|xapp)-[A-Za-z0-9-]{10,}").unwrap(), "SLACK_TOKEN"),

        // Discord tokens (various formats)
        (Regex::new(r"(?-u:\b)[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{27}").unwrap(), "DISCORD_TOKEN"),

        // GitLab tokens (glpat-, glcbt-, etc.)
        (Regex::new(r"(?-u:\b)(?:glpat|glcbt|gloas|glsoat)-[A-Za-z0-9_-]{20,}").unwrap(), "GITLAB_TOKEN"),

        // NPM tokens
        (Regex::new(r"(?-u:\b)npm_[A-Za-z0-9]{36,}").unwrap(), "NPM_TOKEN"),

        // PyPI tokens
        (Regex::new(r"(?-u:\b)pypi-[A-Za-z0-9_-]{50,}").unwrap(), "PYPI_TOKEN"),

        // DigitalOcean tokens
        (Regex::new(r"(?-u:\b)dop_v1_[A-Za-z0-9]{64}").unwrap(), "DIGITALOCEAN_TOKEN"),

        // Telegram bot tokens
        (Regex::new(r"(?-u:\b)\d{8,10}:[A-Za-z0-9_-]{35}").unwrap(), "TELEGRAM_TOKEN"),

        // Twilio tokens
        (Regex::new(r"(?-u:\b)SK[A-Za-z0-9]{32}").unwrap(), "TWILIO_KEY"),

        // SendGrid tokens
        (Regex::new(r"(?-u:\b)SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}").unwrap(), "SENDGRID_KEY"),

        // Mailchimp API keys
        (Regex::new(r"(?-u:\b)[A-Fa-f0-9]{32}-us\d{1,2}").unwrap(), "MAILCHIMP_KEY"),

        // AWS access keys (AKIA...)
        (Regex::new(r"(?-u:\b)AKIA[0-9A-Z]{16}(?-u:\b)").unwrap(), "AWS_KEY"),

        // AWS secret keys (40 char base64-ish after access key context)
        (Regex::new(r"(?i)(?:aws_secret|secret_access_key|aws_secret_access_key)\s*[=:]\s*[A-Za-z0-9/+=]{40}").unwrap(), "AWS_SECRET"),

        // Azure keys
        (Regex::new(r"(?i)(?:azure|az)[_-]?(?:storage|account|key|secret|connection)[_-]?(?:key|string)?\s*[=:]\s*[A-Za-z0-9+/=]{40,}").unwrap(), "AZURE_KEY"),

        // Google Cloud service account key indicators
        (Regex::new(r#""private_key"\s*:\s*"-----BEGIN"#).unwrap(), "GCP_KEY"),
        (Regex::new(r#""private_key_id"\s*:\s*"[a-f0-9]{40}""#).unwrap(), "GCP_KEY"),

        // GitHub tokens (ghp_, gho_, ghu_, ghs_, ghr_)
        (Regex::new(r"(?-u:\b)(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}").unwrap(), "GITHUB_TOKEN"),

        // OpenAI API keys (sk-proj-xxx, sk-xxx with sufficient length)
        (Regex::new(r"(?-u:\b)sk-(?:proj-)?[A-Za-z0-9_-]{20,}").unwrap(), "OPENAI_KEY"),

        // Anthropic API keys
        (Regex::new(r"(?-u:\b)sk-ant-[A-Za-z0-9_-]{20,}").unwrap(), "ANTHROPIC_KEY"),

        // API keys and tokens - common patterns:
        // api_key_xxx, token-xxx (20+ chars after prefix)
        (Regex::new(r"(?-u:\b)(?:api|key|token|secret|bearer)[-_][A-Za-z0-9_-]{20,}").unwrap(), "API_KEY"),

        // Generic bearer tokens in Authorization headers
        (Regex::new(r"(?i)(?-u:\b)(?:authorization|bearer)\s*[:\s]\s*[A-Za-z0-9_-]{20,}").unwrap(), "AUTH_TOKEN"),

        // Environment variable assignments with sensitive names (MUST use = not :, and be SCREAMING_CASE)
        // Matches: STRIPE_SECRET_KEY=xxx, API_TOKEN=xxx, DATABASE_PASSWORD=xxx
        (Regex::new(r"(?-u:\b)[A-Z][A-Z0-9_]*(?:SECRET|TOKEN|KEY|PASSWORD|CREDENTIAL)[A-Z0-9_]*\s*=\s*[^\s,;]{8,}").unwrap(), "ENV_SECRET"),

        // IBAN (International Bank Account Number)
        (Regex::new(r"(?-u:\b)[A-Z]{2}\d{2}[A-Z0-9]{4}\d{7}(?:[A-Z0-9]?){0,16}(?-u:\b)").unwrap(), "IBAN"),

        // Crypto seed phrases (12-24 BIP39 words - detect common patterns)
        // This detects sequences of 12+ lowercase words that could be seed phrases
        (Regex::new(r"(?i)(?-u:\b)(?:seed|recovery|mnemonic|backup)\s*(?:phrase|words?)?\s*[:\s]\s*(?:[a-z]+\s+){11,23}[a-z]+").unwrap(), "SEED_PHRASE"),

        // 2FA backup codes (common formats: XXXX-XXXX, XXXXXXXX, etc.)
        (Regex::new(r"(?i)(?:backup|recovery|2fa|totp)\s*(?:code|key)s?\s*[:\s]\s*(?:[A-Z0-9]{4,8}[-\s]?){2,}").unwrap(), "BACKUP_CODE"),

        // Contextual password detection - redact text following password-related keywords
        // Matches: "password: secret123", "Master Password: mypass", "PIN: 1234", etc.
        // The keyword is preserved, only the value after colon/equals is redacted
        (Regex::new(r"(?i)(?:master\s+)?(?:password|passcode|passphrase|pin|secret\s*key|unlock\s*code|security\s*code)[\s]*[:=][\s]*\S+").unwrap(), "PASSWORD_CONTEXT"),

        // Password input field detection (for OCR of password UIs)
        // Matches sequences of dots/bullets typically shown in password fields
        (Regex::new(r"[•·●○◦⦁⁃]{4,}|\.{8,}|\*{8,}").unwrap(), "PASSWORD_DOTS"),

        // Encryption password UI detection - catches "encryption password" followed by typed text
        // This handles cases where OCR captures label + value without separator
        (Regex::new(r"(?i)(?:encryption|confirm|enter|your)\s+password\s*[A-Za-z0-9!@#$%^&*]{4,}").unwrap(), "PASSWORD_FIELD"),
    ];

    // Password context keywords for replacement - we need to preserve the keyword
    static ref PASSWORD_CONTEXT_PATTERN: Regex = Regex::new(
        r"(?i)((?:master\s+)?(?:password|passcode|passphrase|pin|secret\s*key|unlock\s*code|security\s*code)[\s]*[:=][\s]*)(\S+)"
    ).unwrap();

    // My Number (個人番号): 12 digits. The shape alone also fits slip and order
    // numbers, so it counts only with a valid check digit or next to its label.
    static ref MY_NUMBER: Regex =
        Regex::new(r"(?-u:\b)[0-9]{4}[- ]?[0-9]{4}[- ]?[0-9]{4}(?-u:\b)").unwrap();
    static ref LABELED_MY_NUMBER: Regex = Regex::new(
        r"((?:マイナンバー|個人番号)[^0-9０-９\n]{0,10})[0-9０-９](?:[-－−ー\s]?[0-9０-９]){11}"
    ).unwrap();

    // Numbers that a line break can split, see `split_numbers`.
    static ref SPLIT_NUMBERS: Vec<(Regex, &'static str)> = vec![
        (Regex::new(r"(?-u:\b)(?:\d{4}[- ]?){3}\d{4}(?-u:\b)").unwrap(), "CREDIT_CARD"),
        (Regex::new(JAPANESE_PHONE).unwrap(), "PHONE"),
        (MY_NUMBER.clone(), "MY_NUMBER"),
    ];

    // A run of ASCII and full-width characters. Kanji and kana end it.
    static ref ASCII_LIKE_RUN: Regex = Regex::new(r"[ -~！-～　‐-―−ー]+").unwrap();

    // RegexSet for fast "any PII present?" check — single DFA pass over the text.
    // Most captures have zero PII so this avoids running 27 individual replace_all calls.
    static ref PII_REGEX_SET: RegexSet = RegexSet::new(
        PII_PATTERNS.iter().map(|(re, _)| re.as_str())
    ).unwrap();
}

/// Patterns that run on over any number of words.
const ENDLESS: [&str; 2] = ["CONNECTION_STRING", "URL_WITH_CREDENTIALS"];

/// Represents a region in an image that contains PII and should be redacted
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PiiRegion {
    /// X coordinate (pixels from left)
    pub x: u32,
    /// Y coordinate (pixels from top)
    pub y: u32,
    /// Width of the region in pixels
    pub width: u32,
    /// Height of the region in pixels
    pub height: u32,
    /// Type of PII detected (e.g., "CREDIT_CARD", "SSN", "EMAIL")
    pub pii_type: String,
}

fn is_dash(c: char) -> bool {
    matches!(c, '-' | '－' | 'ー' | '−' | '‐'..='―')
}

fn narrow(c: char) -> char {
    match c {
        '！'..='～' => char::from_u32(c as u32 - 0xFEE0).unwrap_or(c),
        '　' => ' ',
        _ => c,
    }
}

/// Full-width characters to ASCII. Other dashes are converted only between digits,
/// because `ー` is also a letter.
fn narrow_run(run: &str) -> String {
    let chars: Vec<char> = run.chars().map(narrow).collect();
    let digit = |i: usize| chars.get(i).is_some_and(char::is_ascii_digit);
    chars
        .iter()
        .enumerate()
        .map(|(i, &c)| {
            if is_dash(c) && i > 0 && digit(i - 1) && digit(i + 1) {
                '-'
            } else {
                c
            }
        })
        .collect()
}

/// Rewrites full-width runs as ASCII when they hold PII, so that one set of
/// patterns covers both. All other text is returned as it was.
fn narrow_wide_pii(text: &str) -> Cow<'_, str> {
    if text.is_ascii() {
        return Cow::Borrowed(text);
    }
    ASCII_LIKE_RUN.replace_all(text, |run: &Captures| {
        let narrowed = narrow_run(&run[0]);
        if narrowed != run[0] && has_pii(&narrowed) {
            narrowed
        } else {
            run[0].to_string()
        }
    })
}

/// True for 12 digits whose last one is the My Number check digit.
fn is_my_number(text: &str, candidate: Match) -> bool {
    // A 13-digit corporate number can be written as 1-2345-6789-0123.
    let corporate = match text[..candidate.start()].as_bytes() {
        [rest @ .., b'0'..=b'9', b'-'] => !matches!(rest, [.., b'0'..=b'9' | b'-']),
        _ => false,
    };
    if corporate && candidate.as_str().matches('-').count() == 2 {
        return false;
    }
    let digits: Vec<u32> = candidate
        .as_str()
        .chars()
        .filter_map(|c| c.to_digit(10))
        .collect();
    let sum: u32 = digits[..11]
        .iter()
        .rev()
        .zip([2, 3, 4, 5, 6, 7, 2, 3, 4, 5, 6])
        .map(|(digit, weight)| digit * weight)
        .sum();
    let check = match sum % 11 {
        0 | 1 => 0,
        rest => 11 - rest,
    };
    digits[11] == check
}

fn has_my_number(text: &str) -> bool {
    LABELED_MY_NUMBER.is_match(text) || MY_NUMBER.find_iter(text).any(|m| is_my_number(text, m))
}

fn mask_my_numbers(text: &str) -> String {
    let text = LABELED_MY_NUMBER.replace_all(text, "$1[MY_NUMBER]");
    MY_NUMBER
        .replace_all(&text, |found: &Captures| {
            let candidate = found.get(0).expect("group 0 always matches");
            if is_my_number(&text, candidate) {
                "[MY_NUMBER]".to_string()
            } else {
                candidate.as_str().to_string()
            }
        })
        .to_string()
}

fn has_pii(text: &str) -> bool {
    PII_REGEX_SET.is_match(text) || has_my_number(text)
}

pub fn remove_pii(text: &str) -> String {
    let text = &*narrow_wide_pii(text);
    // Fast path: single RegexSet DFA pass checks all patterns at once.
    // Most captured text has zero PII, so we avoid 27 individual replace_all calls.
    let matches: Vec<usize> = PII_REGEX_SET.matches(text).into_iter().collect();
    if matches.is_empty() {
        return mask_my_numbers(text);
    }

    // The patterns below only know the shape of a number. Next to another number
    // they can take a part of it and leave the rest.
    let mut numbers = split_numbers(text);
    if !numbers.is_empty() {
        // The word before a value can go together with a number.
        numbers.extend(labeled_values(text));
    }
    let mut whole = String::new();
    let mut last = 0;
    for (range, label) in whole_values(text, numbers) {
        whole.push_str(&text[last..range.start]);
        whole.push_str(&format!("[{label}]"));
        last = range.end;
    }
    whole.push_str(&text[last..]);

    // Then, handle password context specially - preserve the keyword, redact only the value
    let mut sanitized = PASSWORD_CONTEXT_PATTERN
        .replace_all(&whole, "$1[PASSWORD]")
        .to_string();

    // Only run replace_all for patterns that actually matched
    for idx in matches {
        let (pattern, replacement) = &PII_PATTERNS[idx];
        if *replacement == "PASSWORD_CONTEXT" {
            continue; // Already handled above
        }
        let replacement_bracketed = format!("[{}]", replacement);
        sanitized = pattern
            .replace_all(&sanitized, replacement_bracketed.as_str())
            .to_string();
    }
    mask_my_numbers(&sanitized)
}

/// Where a text holds values that are written with spaces. Other patterns are
/// left out: some of them run on over any number of words.
fn spaced_pii(text: &str) -> Vec<(Range<usize>, &'static str)> {
    let mut numbers = split_numbers(text);
    for (pattern, label) in PII_PATTERNS.iter() {
        if matches!(*label, "CREDIT_CARD" | "PHONE") {
            numbers.extend(pattern.find_iter(text).map(|m| (m.range(), *label)));
        }
    }
    let my_numbers = MY_NUMBER
        .find_iter(text)
        .filter(|found| is_my_number(text, *found));
    numbers.extend(my_numbers.map(|found| (found.range(), "MY_NUMBER")));
    whole_values(text, numbers)
        .into_iter()
        .chain(labeled_values(text))
        .collect()
}

/// Values that are known by the word before them.
fn labeled_values(text: &str) -> Vec<(Range<usize>, &'static str)> {
    let passwords = PASSWORD_CONTEXT_PATTERN
        .captures_iter(text)
        .filter_map(|found| Some((found.get(2)?.range(), "PASSWORD")));
    let my_numbers = LABELED_MY_NUMBER
        .captures_iter(text)
        .filter_map(|found| Some((found.get(1)?.end()..found.get(0)?.end(), "MY_NUMBER")));
    passwords.chain(my_numbers).collect()
}

/// Positions in bytes as positions in characters.
fn in_chars(
    text: &str,
    found: Vec<(Range<usize>, &'static str)>,
) -> Vec<(Range<usize>, &'static str)> {
    let chars = |end: usize| text[..end].chars().count();
    found
        .into_iter()
        .map(|(range, label)| (chars(range.start)..chars(range.end), label))
        .collect()
}

/// Mask the pieces of one text, such as the words of a line. A value that is
/// spread over several pieces is masked in each of them.
pub fn remove_pii_from_parts(parts: &[&str], separator: &str) -> Vec<String> {
    // Narrowing keeps the number of characters, so positions stay the same.
    let text = narrow_run(&parts.join(separator));
    mask_parts(parts, separator, &in_chars(&text, spaced_pii(&text)))
}

/// Mask the pieces of a text at the places found in the whole of it.
fn mask_parts(
    parts: &[&str],
    separator: &str,
    found: &[(Range<usize>, &'static str)],
) -> Vec<String> {
    let mut next = 0;
    parts
        .iter()
        .map(|part| {
            let start = next;
            let end = start + part.chars().count();
            next = end + separator.chars().count();
            let mut masked = String::new();
            let mut last = None;
            let hits: Vec<_> = found
                .iter()
                .filter(|(range, _)| range.start < end && start < range.end)
                .collect();
            if hits.is_empty() {
                return remove_pii(part);
            }
            for (position, c) in (start..).zip(part.chars()) {
                let hit = hits.iter().find(|(range, _)| range.contains(&position));
                match hit {
                    Some((range, _)) if last == Some(range) => {}
                    Some((_, label)) => masked.push_str(&format!("[{label}]")),
                    None => masked.push(c),
                }
                last = hit.map(|(range, _)| range);
            }
            remove_pii(&masked)
        })
        .collect()
}

/// Mask a text that was read from a picture, one line of the picture per line.
/// The result is one line, with the words of different lines apart.
pub fn remove_pii_from_lines(text: &str) -> String {
    let lines: Vec<String> = join_wrapped_words(text)
        .iter()
        .map(|line| remove_pii(line))
        .collect();
    mask_split_values(&lines).join(" ")
}

/// Mask the values that several lines share. Call this when what fits in one
/// line is masked: neighbouring lines of a list easily look like one value.
fn mask_split_values(parts: &[String]) -> Vec<String> {
    let parts: Vec<&str> = parts.iter().map(String::as_str).collect();
    let text = narrow_run(&parts.join(" "));
    let mut found = labeled_values(&text);
    found.extend(split_numbers(&text));
    // Keys next to their label and seed phrases.
    for (pattern, label) in PII_PATTERNS.iter() {
        let done = matches!(*label, "CREDIT_CARD" | "PHONE" | "PASSWORD_CONTEXT");
        if !done && !ENDLESS.contains(label) {
            found.extend(pattern.find_iter(&text).map(|m| (m.range(), *label)));
        }
    }
    mask_parts(&parts, " ", &in_chars(&text, found))
}

/// The lines of a text, with a word that is wrapped to the next line in one
/// piece again.
fn join_wrapped_words(text: &str) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    for next in text.lines() {
        let tail = next.split(char::is_whitespace).next().unwrap_or_default();
        match lines.last_mut() {
            Some(line) if is_wrapped(line, tail) => line.push_str(next),
            _ => lines.push(next.to_string()),
        }
    }
    lines
}

/// True if the first word of a line continues the last word of the line before:
/// a number that breaks at a hyphen, or an address or a key.
fn is_wrapped(line: &str, tail: &str) -> bool {
    let head = line.rsplit(char::is_whitespace).next().unwrap_or_default();
    let digit = |c: char| c.is_ascii_digit();
    if tail.starts_with(digit) && head.strip_suffix('-').is_some_and(|n| n.ends_with(digit)) {
        // A number that is whole by itself does not continue the line above it.
        return !has_pii(tail);
    }
    let word = format!("{head}{tail}");
    PII_PATTERNS.iter().any(|(pattern, label)| {
        let whole = match *label {
            // Looked for in the whole text, see `mask_split_values`.
            "CREDIT_CARD" | "PHONE" | "SSN" | "PASSWORD_CONTEXT" => return false,
            // An address that is complete is not continued.
            "EMAIL" | "IP_ADDRESS" => pattern.is_match(head),
            _ => false,
        };
        !whole
            && pattern
                .find_iter(&word)
                .any(|m| m.start() < head.len() && head.len() < m.end())
    })
}

/// These numbers of a text, each together with everything that other patterns
/// find at the same place. In order, and apart from each other.
fn whole_values(
    text: &str,
    mut numbers: Vec<(Range<usize>, &'static str)>,
) -> Vec<(Range<usize>, &'static str)> {
    if numbers.is_empty() {
        return numbers;
    }
    let meets = |a: &Range<usize>, b: &Range<usize>| a.start < b.end && b.start < a.end;
    let mut found: Vec<_> = PII_REGEX_SET
        .matches(text)
        .into_iter()
        .map(|pattern| &PII_PATTERNS[pattern])
        // A label stays readable, and some patterns run on over any number of words.
        .filter(|(_, label)| *label != "PASSWORD_CONTEXT" && !ENDLESS.contains(label))
        .flat_map(|(pattern, label)| pattern.find_iter(text).map(|m| (m.range(), *label)))
        .filter(|(value, _)| numbers.iter().any(|(number, _)| meets(value, number)))
        .collect();
    found.append(&mut numbers);
    found.sort_by_key(|(range, _)| (range.start, Reverse(range.end)));
    let mut whole: Vec<(Range<usize>, &'static str)> = Vec::new();
    for (range, label) in found {
        match whole.last_mut() {
            Some((last, _)) if meets(last, &range) => last.end = last.end.max(range.end),
            _ => whole.push((range, label)),
        }
    }
    whole
}

/// Numbers that pass their check, also next to other numbers or over several
/// lines. Numbers that only stand below each other, such as those of a list,
/// mostly fail the checks.
fn split_numbers(text: &str) -> Vec<(Range<usize>, &'static str)> {
    let in_longer_number = |m: &Match| {
        let part = |c: char| c == '-' || c.is_ascii_digit();
        text[..m.start()].ends_with(part) || text[m.end()..].starts_with(part)
    };
    let mut found = Vec::new();
    for (pattern, label) in SPLIT_NUMBERS.iter() {
        let mut from = 0;
        while let Some(m) = pattern.find_at(text, from) {
            let real = !in_longer_number(&m)
                && match *label {
                    "CREDIT_CARD" => is_card_number(m.as_str()),
                    "MY_NUMBER" => is_my_number(text, m),
                    _ => true,
                };
            if real {
                found.push((m.range(), *label));
            }
            // The next group of digits may start the real number, even if these
            // digits pass the check by chance.
            from = m.start() + 1;
        }
    }
    found
}

/// True for the first digits of a card brand and a valid check digit (Luhn).
fn is_card_number(text: &str) -> bool {
    let digits: Vec<u32> = text.chars().filter_map(|c| c.to_digit(10)).collect();
    let first = digits.iter().take(4).fold(0, |n, digit| n * 10 + digit);
    let sum: u32 = digits
        .iter()
        .rev()
        .enumerate()
        .map(|(i, &digit)| match i % 2 {
            0 => digit,
            _ => digit * 2 / 10 + digit * 2 % 10,
        })
        .sum();
    (matches!(first, 3000..=6999) || matches!(first, 2221..=2720)) && sum % 10 == 0
}

/// Remove PII from OCR text_json entries
///
/// This function sanitizes the "text" field in each OCR bounding box entry,
/// preserving the coordinate information while redacting any PII.
pub fn remove_pii_from_text_json(
    text_json: &[HashMap<String, String>],
) -> Vec<HashMap<String, String>> {
    // Entries are single words, so a number written with spaces fills several.
    let line = |entry: &HashMap<String, String>| {
        ["block_num", "par_num", "line_num"].map(|key| entry.get(key).cloned())
    };
    let words: Vec<_> = text_json
        .iter()
        .filter_map(|entry| Some((line(entry), entry.get("text")?)))
        .collect();
    // Two lines with a wrapped word between them are masked as one, as in
    // `join_wrapped_words`.
    let mut joined: Vec<(usize, String)> = Vec::new();
    let mut places = Vec::new();
    let mut line_before = None;
    for (line, word) in &words {
        let starts_line = line_before != Some(line);
        match joined.last_mut() {
            Some((_, last)) if starts_line && is_wrapped(last, word) => last.push_str(word),
            last => {
                let row = last.map_or(0, |(row, _)| *row + usize::from(starts_line));
                joined.push((row, word.to_string()));
            }
        }
        places.push(joined.len() - 1);
        line_before = Some(line);
    }
    let masked: Vec<String> = joined
        .chunk_by(|a, b| a.0 == b.0)
        .flat_map(|line| {
            let words: Vec<&str> = line.iter().map(|(_, word)| word.as_str()).collect();
            remove_pii_from_parts(&words, " ")
        })
        .collect();
    let masked = mask_split_values(&masked);
    // Every piece keeps its place: the label of the whole word, or its own text.
    let mut texts = words.iter().zip(places).map(|((_, word), place)| {
        if masked[place] == joined[place].1 {
            word.to_string()
        } else {
            masked[place].clone()
        }
    });
    text_json
        .iter()
        .map(|entry| {
            let mut sanitized_entry = entry.clone();
            if let Some(text) = sanitized_entry.get_mut("text") {
                *text = texts.next().expect("one text for each word");
            }
            sanitized_entry
        })
        .collect()
}

/// Check if a given text contains PII
pub fn contains_pii(text: &str) -> bool {
    has_pii(&narrow_wide_pii(text))
}

/// Get the PII type for a given text, if any
pub fn get_pii_type(text: &str) -> Option<String> {
    let text = &*narrow_wide_pii(text);
    for (pattern, pii_type) in PII_PATTERNS.iter() {
        if pattern.is_match(text) {
            return Some(pii_type.to_string());
        }
    }
    has_my_number(text).then(|| "MY_NUMBER".to_string())
}

/// The PII type named by a placeholder that [`remove_pii`] left behind.
fn masked_pii_type(text: &str) -> Option<String> {
    PII_PATTERNS
        .iter()
        .map(|(_, label)| *label)
        .chain(["PASSWORD", "MY_NUMBER"])
        .find(|label| text.contains(&format!("[{label}]")))
        .map(str::to_string)
}

/// Detect PII regions from OCR text_json output with bounding boxes.
///
/// The text_json is expected to contain entries with:
/// - "text": the recognized text
/// - "left", "top", "width", "height": bounding box (can be normalized 0-1 or pixels)
///
/// If coordinates are normalized (0-1 range), they will be converted to pixels
/// using the provided image dimensions.
///
/// # Arguments
/// * `text_json` - Vector of HashMaps containing OCR results with bounding boxes
/// * `image_width` - Width of the image in pixels
/// * `image_height` - Height of the image in pixels
///
/// # Returns
/// Vector of PiiRegion structs representing areas to redact
pub fn detect_pii_regions(
    text_json: &[HashMap<String, String>],
    image_width: u32,
    image_height: u32,
) -> Vec<PiiRegion> {
    let mut regions = Vec::new();

    for entry in text_json {
        let text = match entry.get("text") {
            Some(t) => t,
            None => continue,
        };

        // Check if this text contains PII, or did before it was masked
        let pii_type = match get_pii_type(text).or_else(|| masked_pii_type(text)) {
            Some(t) => t,
            None => continue,
        };

        // Parse bounding box coordinates
        let left = match entry.get("left").and_then(|v| v.parse::<f64>().ok()) {
            Some(v) => v,
            None => continue,
        };
        let top = match entry.get("top").and_then(|v| v.parse::<f64>().ok()) {
            Some(v) => v,
            None => continue,
        };
        let width = match entry.get("width").and_then(|v| v.parse::<f64>().ok()) {
            Some(v) => v,
            None => continue,
        };
        let height = match entry.get("height").and_then(|v| v.parse::<f64>().ok()) {
            Some(v) => v,
            None => continue,
        };

        // Determine if coordinates are normalized (0-1) or pixel values
        // Apple OCR returns normalized, Tesseract returns pixels
        let (x_px, y_px, w_px, h_px) = if left <= 1.0 && top <= 1.0 && width <= 1.0 && height <= 1.0
        {
            // Normalized coordinates (Apple OCR style)
            // Note: Apple's coordinate system has origin at bottom-left, so we need to flip Y
            let x = (left * image_width as f64) as u32;
            let y = ((1.0 - top - height) * image_height as f64) as u32;
            let w = (width * image_width as f64) as u32;
            let h = (height * image_height as f64) as u32;
            (x, y, w, h)
        } else {
            // Pixel coordinates (Tesseract style)
            (left as u32, top as u32, width as u32, height as u32)
        };

        // Add some padding around the region for better coverage
        let padding = 5u32;
        let x_padded = x_px.saturating_sub(padding);
        let y_padded = y_px.saturating_sub(padding);
        let w_padded = (w_px + padding * 2).min(image_width - x_padded);
        let h_padded = (h_px + padding * 2).min(image_height - y_padded);

        regions.push(PiiRegion {
            x: x_padded,
            y: y_padded,
            width: w_padded,
            height: h_padded,
            pii_type,
        });
    }

    regions
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_value_spread_over_several_words_is_masked_in_each_of_them() {
        let masked = |line: &str| {
            let words: Vec<&str> = line.split(' ').collect();
            remove_pii_from_parts(&words, " ").join(" ")
        };
        assert_eq!(
            masked("番号 1234 5678 9018 です"),
            "番号 [MY_NUMBER] [MY_NUMBER] [MY_NUMBER] です"
        );
        assert_eq!(
            masked("番号 １２３４ ５６７８ ９０１８ です"),
            "番号 [MY_NUMBER] [MY_NUMBER] [MY_NUMBER] です"
        );
        assert_eq!(
            masked("カード 4111 1111 1111 1111"),
            "カード [CREDIT_CARD] [CREDIT_CARD] [CREDIT_CARD] [CREDIT_CARD]"
        );
        assert_eq!(masked("電話:03 1234 5678"), "電話:[PHONE] [PHONE] [PHONE]");
        // Text recognition drops the space after the country code.
        assert_eq!(masked("+8190-1234-5678"), "[PHONE]");
        assert_eq!(
            masked("password: hunter2 次へ"),
            "password: [PASSWORD] 次へ"
        );
        // Within one word the result is the same as for a single text.
        assert_eq!(masked("宛先 taro@example.com"), "宛先 [EMAIL]");
        for ordinary in [
            "1234 5678 9012 伝票",
            "https://example.com 10:30 会議 @tanaka さん",
            "１,２３４円 と 5,678円",
        ] {
            assert_eq!(masked(ordinary), ordinary);
        }
    }

    #[test]
    fn regions_are_still_found_after_the_text_was_masked() {
        let entry = |text: &str| {
            [
                ("text", text),
                ("left", "10"),
                ("top", "10"),
                ("width", "20"),
                ("height", "10"),
            ]
            .map(|(key, value)| (key.to_string(), value.to_string()))
            .into()
        };
        let raw = [
            entry("taro@example.com"),
            entry("担当 090-1234-5678"),
            entry("password: hunter2"),
            entry("[案] 見積書"),
        ];
        let masked = remove_pii_from_text_json(&raw);
        assert!(!format!("{masked:?}").contains("taro@"));
        assert_eq!(detect_pii_regions(&raw, 100, 100).len(), 3);
        assert_eq!(detect_pii_regions(&masked, 100, 100).len(), 3);
    }

    #[test]
    fn test_remove_pii() {
        let input =
            "My card is 1234-5678-9012-3456 and SSN is 123-45-6789. Email: test@example.com";
        let expected = "My card is [CREDIT_CARD] and SSN is [SSN]. Email: [EMAIL]";
        assert_eq!(remove_pii(input), expected);
    }

    #[test]
    fn test_contains_pii_credit_card() {
        assert!(contains_pii("4532-1234-5678-9012"));
        assert!(contains_pii("4532 1234 5678 9012"));
        assert!(contains_pii("4532123456789012"));
    }

    #[test]
    fn test_contains_pii_ssn() {
        assert!(contains_pii("123-45-6789"));
    }

    #[test]
    fn test_contains_pii_email() {
        assert!(contains_pii("test@example.com"));
        assert!(contains_pii("user.name+tag@domain.co.uk"));
    }

    #[test]
    fn test_contains_pii_negative() {
        assert!(!contains_pii("Hello World"));
        assert!(!contains_pii("1234"));
        assert!(!contains_pii("not an email"));
    }

    #[test]
    fn test_get_pii_type() {
        assert_eq!(
            get_pii_type("4532-1234-5678-9012"),
            Some("CREDIT_CARD".to_string())
        );
        assert_eq!(get_pii_type("123-45-6789"), Some("SSN".to_string()));
        assert_eq!(get_pii_type("test@example.com"), Some("EMAIL".to_string()));
        assert_eq!(get_pii_type("Hello World"), None);
    }

    #[test]
    fn test_detect_pii_regions_credit_card_normalized() {
        // Simulating Apple OCR output with normalized coordinates
        let text_json = vec![HashMap::from([
            ("text".to_string(), "4532-1234-5678-9012".to_string()),
            ("left".to_string(), "0.1".to_string()),
            ("top".to_string(), "0.8".to_string()), // Apple has bottom-left origin
            ("width".to_string(), "0.3".to_string()),
            ("height".to_string(), "0.05".to_string()),
        ])];

        let regions = detect_pii_regions(&text_json, 1920, 1080);

        assert_eq!(regions.len(), 1);
        assert_eq!(regions[0].pii_type, "CREDIT_CARD");
        // With padding of 5px, x should be (0.1 * 1920) - 5 = 192 - 5 = 187
        assert!(regions[0].x > 0);
        assert!(regions[0].width > 0);
        assert!(regions[0].height > 0);
    }

    #[test]
    fn test_detect_pii_regions_pixel_coordinates() {
        // Simulating Tesseract output with pixel coordinates
        let text_json = vec![HashMap::from([
            ("text".to_string(), "test@example.com".to_string()),
            ("left".to_string(), "100".to_string()),
            ("top".to_string(), "200".to_string()),
            ("width".to_string(), "300".to_string()),
            ("height".to_string(), "50".to_string()),
        ])];

        let regions = detect_pii_regions(&text_json, 1920, 1080);

        assert_eq!(regions.len(), 1);
        assert_eq!(regions[0].pii_type, "EMAIL");
        // With padding, x should be 100 - 5 = 95
        assert_eq!(regions[0].x, 95);
        assert_eq!(regions[0].y, 195);
    }

    #[test]
    fn test_detect_pii_regions_multiple() {
        let text_json = vec![
            HashMap::from([
                ("text".to_string(), "4532-1234-5678-9012".to_string()),
                ("left".to_string(), "100".to_string()),
                ("top".to_string(), "100".to_string()),
                ("width".to_string(), "200".to_string()),
                ("height".to_string(), "30".to_string()),
            ]),
            HashMap::from([
                ("text".to_string(), "123-45-6789".to_string()),
                ("left".to_string(), "100".to_string()),
                ("top".to_string(), "200".to_string()),
                ("width".to_string(), "150".to_string()),
                ("height".to_string(), "30".to_string()),
            ]),
            HashMap::from([
                ("text".to_string(), "Normal text here".to_string()),
                ("left".to_string(), "100".to_string()),
                ("top".to_string(), "300".to_string()),
                ("width".to_string(), "200".to_string()),
                ("height".to_string(), "30".to_string()),
            ]),
        ];

        let regions = detect_pii_regions(&text_json, 1920, 1080);

        assert_eq!(regions.len(), 2);
        assert_eq!(regions[0].pii_type, "CREDIT_CARD");
        assert_eq!(regions[1].pii_type, "SSN");
    }

    #[test]
    fn test_detect_pii_regions_no_pii() {
        let text_json = vec![HashMap::from([
            ("text".to_string(), "Hello World".to_string()),
            ("left".to_string(), "100".to_string()),
            ("top".to_string(), "100".to_string()),
            ("width".to_string(), "200".to_string()),
            ("height".to_string(), "30".to_string()),
        ])];

        let regions = detect_pii_regions(&text_json, 1920, 1080);
        assert!(regions.is_empty());
    }

    #[test]
    fn test_detect_pii_regions_missing_coordinates() {
        let text_json = vec![HashMap::from([
            ("text".to_string(), "4532-1234-5678-9012".to_string()),
            // Missing bounding box coordinates
        ])];

        let regions = detect_pii_regions(&text_json, 1920, 1080);
        assert!(regions.is_empty());
    }

    #[test]
    fn test_detect_pii_regions_empty_input() {
        let text_json: Vec<HashMap<String, String>> = vec![];
        let regions = detect_pii_regions(&text_json, 1920, 1080);
        assert!(regions.is_empty());
    }

    // ==================== NEW PATTERN TESTS ====================

    #[test]
    fn test_contains_pii_phone_numbers() {
        // US formats with formatting (separators, parens, or country code)
        assert!(contains_pii("Call me at 234-567-8901"));
        assert!(contains_pii("Phone: (234) 567-8901"));
        assert!(contains_pii("Cell: 234.567.8901"));
        assert!(contains_pii("+1-234-567-8901"));
        assert!(contains_pii("+12345678901")); // country code makes it a phone

        // Bare digit sequences should NOT match (#2340)
        assert!(!contains_pii("2345678901"));
        assert!(!contains_pii("Room 1234"));
        assert!(!contains_pii("Order #12345"));
    }

    #[test]
    fn test_remove_pii_phone_numbers() {
        assert_eq!(remove_pii("Call me at 234-567-8901"), "Call me at [PHONE]");
        assert_eq!(remove_pii("Phone: (555) 123-4567"), "Phone: [PHONE]");
        assert_eq!(
            remove_pii("Reach me at +1-800-555-1234"),
            "Reach me at [PHONE]"
        );
    }

    #[test]
    fn test_phone_no_false_positive_on_accessibility_bounds() {
        // Accessibility tree bounding box coordinates must NOT be redacted as phone numbers.
        // Real bug: the TS redactPii() in share-logs-button.tsx was mangling these values
        // e.g. "left": 47692 became "left": [PHONE]7692
        let bounds_json = r#"{"left": 47692, "top": 111658, "width": 44767, "height": 39496}"#;
        assert_eq!(remove_pii(bounds_json), bounds_json);

        // Individual coordinate values should not match
        assert!(!contains_pii("47692"));
        assert!(!contains_pii("111658"));
        assert!(!contains_pii("44767"));
        assert!(!contains_pii("39496"));
        assert!(!contains_pii("62796"));
        assert!(!contains_pii("16272"));

        // Coordinates in structured text (Pi chat output)
        let structured = r#""left_bound": 47692, "top_bound": 111658, "width_bound": 44767"#;
        assert_eq!(remove_pii(structured), structured);
    }

    #[test]
    fn test_phone_no_false_positive_on_numeric_ids_and_hashes() {
        // Frame IDs, hash values, monitor IDs from logs
        assert!(!contains_pii("frame_id: 549130407"));
        assert!(!contains_pii("monitor 605818409"));
        assert!(!contains_pii("hash=5542957767813040527"));
        assert!(!contains_pii("pid: 25616"));
        assert!(!contains_pii("elapsed=100.4287155s"));
        assert!(!contains_pii("rows_returned=1434"));

        // Timestamps and durations should not match
        assert!(!contains_pii("age: 2624s"));
        assert!(!contains_pii("poll=300s"));

        // Meeting IDs
        assert!(!contains_pii("meeting started (id=68)"));
    }

    #[test]
    fn test_phone_no_false_positive_on_pixel_dimensions() {
        // Monitor resolution strings
        assert!(!contains_pii("2880x1800"));
        assert!(!contains_pii("1920x1080"));

        // Size/compression stats from snapshot compaction
        let compaction = "snapshot compaction: 59 frames, 22.2MB to 8.9MB (2.5x), 59 JPEGs deleted";
        assert_eq!(remove_pii(compaction), compaction);
    }

    #[test]
    fn test_contains_pii_ip_addresses() {
        assert!(contains_pii("Server IP: 192.168.1.1"));
        assert!(contains_pii("Connect to 10.0.0.1"));
        assert!(contains_pii("8.8.8.8"));
        assert!(contains_pii("255.255.255.0"));

        // Should NOT match invalid IPs
        assert!(!contains_pii("Version 1.2.3"));
        assert!(!contains_pii("999.999.999.999")); // Invalid octets
    }

    #[test]
    fn test_remove_pii_ip_addresses() {
        assert_eq!(
            remove_pii("Server at 192.168.1.100"),
            "Server at [IP_ADDRESS]"
        );
        assert_eq!(
            remove_pii("DNS: 8.8.8.8 and 8.8.4.4"),
            "DNS: [IP_ADDRESS] and [IP_ADDRESS]"
        );
    }

    #[test]
    fn test_contains_pii_api_keys() {
        // Generic API keys
        assert!(contains_pii("sk-1234567890abcdefghij"));
        assert!(contains_pii("api_key_abcdefghijklmnopqrst"));
        assert!(contains_pii("token-abcdefghijklmnopqrstuvwx"));

        // AWS keys
        assert!(contains_pii("AKIAIOSFODNN7EXAMPLE"));

        // GitHub tokens
        assert!(contains_pii("ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"));

        // Should NOT match short strings
        assert!(!contains_pii("sk-short"));
        assert!(!contains_pii("api_key"));
    }

    #[test]
    fn test_remove_pii_api_keys() {
        // OpenAI keys now have their own pattern
        assert_eq!(
            remove_pii("Use key sk-proj-1234567890abcdefghijklmnop"),
            "Use key [OPENAI_KEY]"
        );
        assert_eq!(remove_pii("AWS: AKIAIOSFODNN7EXAMPLE"), "AWS: [AWS_KEY]");
        assert_eq!(
            remove_pii("GitHub token: ghp_abcdefghijklmnopqrstuvwxyz1234567890"),
            "GitHub token: [GITHUB_TOKEN]"
        );
    }

    #[test]
    fn test_get_pii_type_new_patterns() {
        assert_eq!(get_pii_type("234-567-8901"), Some("PHONE".to_string()));
        assert_eq!(get_pii_type("192.168.1.1"), Some("IP_ADDRESS".to_string()));
        // sk- prefix now matches OPENAI_KEY specifically
        assert_eq!(
            get_pii_type("sk-abcdefghijklmnopqrst"),
            Some("OPENAI_KEY".to_string())
        );
        assert_eq!(
            get_pii_type("AKIAIOSFODNN7EXAMPLE"),
            Some("AWS_KEY".to_string())
        );
        assert_eq!(
            get_pii_type("ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"),
            Some("GITHUB_TOKEN".to_string())
        );
    }

    #[test]
    fn test_remove_pii_mixed_new_patterns() {
        let input = "Contact: 555-123-4567, server 10.0.0.1, key sk-abcdefghijklmnopqrstuvwxyz";
        let result = remove_pii(input);

        assert!(result.contains("[PHONE]"));
        assert!(result.contains("[IP_ADDRESS]"));
        // sk- prefix now matches OPENAI_KEY
        assert!(result.contains("[OPENAI_KEY]"));
        assert!(!result.contains("555-123-4567"));
        assert!(!result.contains("10.0.0.1"));
        assert!(!result.contains("sk-"));
    }

    #[test]
    fn test_pii_removal_performance_with_new_patterns() {
        use std::time::Instant;

        // Text with all PII types
        let input = "Email john@test.com, call 555-123-4567, SSN 123-45-6789, \
                    card 4111-1111-1111-1111, IP 192.168.1.1, key sk-abcdefghij1234567890";

        let start = Instant::now();
        for _ in 0..1000 {
            let _ = remove_pii(input);
        }
        let duration = start.elapsed();

        // Should still be fast even with more patterns
        assert!(
            duration.as_millis() < 200,
            "PII removal too slow with new patterns: {:?} for 1000 iterations",
            duration
        );
    }

    // ==================== TEXT_JSON PII REMOVAL TESTS ====================

    #[test]
    fn test_remove_pii_from_text_json_basic() {
        let text_json = vec![
            HashMap::from([
                ("text".to_string(), "test@example.com".to_string()),
                ("left".to_string(), "100".to_string()),
                ("top".to_string(), "200".to_string()),
            ]),
            HashMap::from([
                ("text".to_string(), "Normal text".to_string()),
                ("left".to_string(), "150".to_string()),
                ("top".to_string(), "250".to_string()),
            ]),
        ];

        let result = remove_pii_from_text_json(&text_json);

        assert_eq!(result.len(), 2);
        assert_eq!(result[0].get("text").unwrap(), "[EMAIL]");
        assert_eq!(result[0].get("left").unwrap(), "100"); // Coordinates preserved
        assert_eq!(result[1].get("text").unwrap(), "Normal text"); // Non-PII unchanged
    }

    #[test]
    fn test_remove_pii_from_text_json_multiple_pii_types() {
        let text_json = vec![
            HashMap::from([
                ("text".to_string(), "4532-1234-5678-9012".to_string()),
                ("left".to_string(), "10".to_string()),
            ]),
            HashMap::from([
                ("text".to_string(), "123-45-6789".to_string()),
                ("left".to_string(), "20".to_string()),
            ]),
            HashMap::from([
                ("text".to_string(), "555-123-4567".to_string()),
                ("left".to_string(), "30".to_string()),
            ]),
        ];

        let result = remove_pii_from_text_json(&text_json);

        assert_eq!(result[0].get("text").unwrap(), "[CREDIT_CARD]");
        assert_eq!(result[1].get("text").unwrap(), "[SSN]");
        assert_eq!(result[2].get("text").unwrap(), "[PHONE]");
    }

    #[test]
    fn test_remove_pii_from_text_json_empty() {
        let text_json: Vec<HashMap<String, String>> = vec![];
        let result = remove_pii_from_text_json(&text_json);
        assert!(result.is_empty());
    }

    #[test]
    fn test_remove_pii_from_text_json_no_text_field() {
        let text_json = vec![HashMap::from([
            ("left".to_string(), "100".to_string()),
            ("top".to_string(), "200".to_string()),
        ])];

        let result = remove_pii_from_text_json(&text_json);

        // Should return entry unchanged if no text field
        assert_eq!(result.len(), 1);
        assert!(!result[0].contains_key("text"));
        assert_eq!(result[0].get("left").unwrap(), "100");
    }

    // ==================== PASSWORD CONTEXT REDACTION TESTS ====================

    #[test]
    fn test_password_context_basic() {
        // Basic password: value patterns
        assert_eq!(remove_pii("password: secret123"), "password: [PASSWORD]");
        assert_eq!(remove_pii("Password: MyP@ssw0rd!"), "Password: [PASSWORD]");
        assert_eq!(remove_pii("PASSWORD: test"), "PASSWORD: [PASSWORD]");
    }

    #[test]
    fn test_password_context_master_password() {
        // Master password patterns (common in password managers)
        assert_eq!(
            remove_pii("master password: myMasterSecret"),
            "master password: [PASSWORD]"
        );
        assert_eq!(
            remove_pii("Master Password: bitwarden123"),
            "Master Password: [PASSWORD]"
        );
    }

    #[test]
    fn test_password_context_variants() {
        // Different password-related keywords
        assert_eq!(remove_pii("passcode: 123456"), "passcode: [PASSWORD]");
        // Note: passphrase captures first token only to avoid over-redacting
        assert!(remove_pii("passphrase: correct horse battery staple")
            .contains("passphrase: [PASSWORD]"));
        assert_eq!(remove_pii("PIN: 1234"), "PIN: [PASSWORD]");
        assert_eq!(
            remove_pii("secret key: abc123xyz"),
            "secret key: [PASSWORD]"
        );
        assert_eq!(remove_pii("unlock code: 9876"), "unlock code: [PASSWORD]");
        assert_eq!(
            remove_pii("security code: 789"),
            "security code: [PASSWORD]"
        );
    }

    #[test]
    fn test_password_context_equals_sign() {
        // Equals sign as separator
        assert_eq!(remove_pii("password=secret123"), "password=[PASSWORD]");
        assert_eq!(remove_pii("PASSWORD = mypass"), "PASSWORD = [PASSWORD]");
    }

    #[test]
    fn test_password_context_in_sentence() {
        // Password in context of other text
        let result = remove_pii("Please enter your password: hunter2 to continue");
        assert!(result.contains("password: [PASSWORD]"));
        assert!(result.contains("to continue"));
    }

    #[test]
    fn test_password_context_multiple() {
        // Multiple password fields
        let input = "password: pass1 and PIN: 1234";
        let result = remove_pii(input);
        assert!(result.contains("password: [PASSWORD]"));
        assert!(result.contains("PIN: [PASSWORD]"));
    }

    #[test]
    fn test_password_context_no_false_positives() {
        // Should NOT redact these
        assert_eq!(
            remove_pii("I forgot my password"),
            "I forgot my password" // No colon/equals, no value to redact
        );
        assert_eq!(
            remove_pii("password manager app"),
            "password manager app" // No colon/equals
        );
        assert_eq!(remove_pii("reset password link"), "reset password link");
    }

    #[test]
    fn test_password_context_preserves_keyword() {
        // The keyword should be preserved for context
        let result = remove_pii("Master Password: secret");
        assert!(result.starts_with("Master Password:"));
        assert!(result.contains("[PASSWORD]"));
        assert!(!result.contains("secret"));
    }

    #[test]
    fn test_password_context_with_other_pii() {
        // Password context combined with other PII types
        let input = "Email: test@example.com, password: secret123, phone: 555-123-4567";
        let result = remove_pii(input);
        assert!(result.contains("[EMAIL]"));
        assert!(result.contains("[PASSWORD]"));
        assert!(result.contains("[PHONE]"));
    }

    // ==================== NEW PATTERN TESTS (2024 additions) ====================

    #[test]
    fn test_jwt_token_detection() {
        // Supabase/Auth0 style JWT tokens
        let jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";
        assert!(contains_pii(jwt));
        assert_eq!(get_pii_type(jwt), Some("JWT_TOKEN".to_string()));

        let result = remove_pii(&format!("Token: {}", jwt));
        assert!(result.contains("[JWT_TOKEN]"));
        assert!(!result.contains("eyJ"));
    }

    #[test]
    fn test_stripe_key_detection() {
        // Stripe webhook secrets
        assert!(contains_pii("whsec_BnlsS222bkRvslineRtsak70Nxo10467"));
        assert_eq!(
            get_pii_type("whsec_BnlsS222bkRvslineRtsak70Nxo10467"),
            Some("STRIPE_KEY".to_string())
        );

        // Stripe secret keys
        assert!(contains_pii("sk_live_51ABC123def456GHI789"));
        assert!(contains_pii("sk_test_abcdefghijklmnop"));
        assert!(contains_pii("pk_live_abcdefghijklmnop"));
        assert!(contains_pii("rk_live_abcdefghijklmnop"));

        let result = remove_pii("STRIPE_WEBHOOK_SECRET=whsec_BnlsS222bkRvslineRtsak70Nxo10467");
        assert!(result.contains("[STRIPE_KEY]") || result.contains("[ENV_SECRET]"));
    }

    #[test]
    fn test_supabase_key_detection() {
        // Supabase publishable and secret keys
        assert!(contains_pii("sb_publishable_ltaNA123456789"));
        assert!(contains_pii("sb_secret_YpotE123456789abcdef"));

        let result = remove_pii("Key: sb_publishable_ltaNA123456789");
        assert!(result.contains("[SUPABASE_KEY]"));
    }

    #[test]
    fn test_env_variable_secrets() {
        // Environment variable assignments with secrets
        assert!(contains_pii("STRIPE_SECRET_KEY=sk_live_abc123def456"));
        assert!(contains_pii("DATABASE_PASSWORD=mydbpassword123"));
        assert!(contains_pii("API_TOKEN=abcdefghijklmnop"));
        assert!(contains_pii("SUPABASE_ACCESS_TOKEN=eyJhbGciOi"));

        let result = remove_pii("export STRIPE_SECRET_KEY=sk_live_abc123def456ghi");
        assert!(
            result.contains("[ENV_SECRET]") || result.contains("[STRIPE_KEY]"),
            "Result was: {}",
            result
        );
    }

    #[test]
    fn test_openai_key_detection() {
        // OpenAI API keys
        assert!(contains_pii("sk-proj-abcdefghijklmnopqrstuvwxyz"));
        assert!(contains_pii("sk-abcdefghijklmnopqrstuvwxyz123"));

        let result = remove_pii("OPENAI_API_KEY=sk-proj-abc123def456ghi789jkl");
        assert!(
            result.contains("[OPENAI_KEY]") || result.contains("[ENV_SECRET]"),
            "Result was: {}",
            result
        );
    }

    #[test]
    fn test_auth_token_detection() {
        // Authorization headers
        assert!(contains_pii(
            "Authorization: Bearer abc123def456ghi789jkl012"
        ));
        assert!(contains_pii("bearer eyJhbGciOiJIUzI1NiIsInR5cCI"));

        let result = remove_pii("Authorization: Bearer abc123def456ghi789jkl012mno");
        assert!(result.contains("[AUTH_TOKEN]") || result.contains("[JWT_TOKEN]"));
    }

    #[test]
    fn test_password_dots_detection() {
        // Password field dots/bullets from OCR (need 8+ for dots/asterisks, 4+ for bullets)
        assert!(contains_pii("••••••••"));
        assert!(contains_pii("●●●●●●●●"));
        assert!(contains_pii(".........."));
        assert!(contains_pii("****************"));

        let result = remove_pii("Password: ••••••••••");
        assert!(result.contains("[PASSWORD_DOTS]") || result.contains("[PASSWORD]"));
    }

    #[test]
    fn test_password_field_ocr_detection() {
        // OCR captures of password input fields without separators
        // This was the actual failing case: "encryption passwordhesaasasdd"
        assert!(contains_pii("encryption password hesaasasdd"));
        assert!(contains_pii("confirm password mySecret123"));
        assert!(contains_pii("enter password testpass"));
        assert!(contains_pii("set your password newpass123"));

        let result = remove_pii("encryption password hesaasasdd");
        assert!(
            result.contains("[PASSWORD_FIELD]"),
            "Result was: {}",
            result
        );
    }

    #[test]
    fn test_combined_new_patterns() {
        // Test multiple new patterns together
        let input = "JWT: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc \
                     Stripe: whsec_abc123def456ghi789 \
                     Supabase: sb_publishable_xyz789 \
                     Password: ••••••••";

        let result = remove_pii(input);

        assert!(!result.contains("eyJ"), "JWT not redacted");
        assert!(!result.contains("whsec_"), "Stripe key not redacted");
        assert!(
            !result.contains("sb_publishable_"),
            "Supabase key not redacted"
        );
        assert!(!result.contains("••••"), "Password dots not redacted");
    }

    #[test]
    fn test_real_world_leaked_examples() {
        // Based on actual leaks found in the user's data

        // Stripe webhook secret from terminal
        let _stripe_leak = "whsec BnlsS222bkRvslineRtsak70Nxo10467";
        // Note: This has a space instead of underscore - edge case
        // The pattern expects underscore, so let's test the proper format
        let stripe_proper = "whsec_BnlsS222bkRvslineRtsak70Nxo10467";
        assert!(contains_pii(stripe_proper));

        // Supabase JWT from dashboard
        let _supabase_jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";
        // This is truncated but should still match the pattern start
        assert!(contains_pii(
            "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSJ9.abc123"
        ));

        // Password being typed in settings UI
        let password_ui = "encryption password hesaasasdd";
        assert!(
            contains_pii(password_ui),
            "Failed to detect password in UI: {}",
            password_ui
        );
    }

    // ==================== PRIVATE KEYS & CONNECTION STRINGS ====================

    #[test]
    fn test_private_key_detection() {
        assert!(contains_pii("-----BEGIN RSA PRIVATE KEY-----"));
        assert!(contains_pii("-----BEGIN OPENSSH PRIVATE KEY-----"));
        assert!(contains_pii("-----BEGIN PGP PRIVATE KEY-----"));
        assert!(contains_pii("-----BEGIN EC PRIVATE KEY-----"));
        assert!(contains_pii("-----BEGIN DSA PRIVATE KEY-----"));

        let result = remove_pii("Key: -----BEGIN RSA PRIVATE KEY-----");
        assert!(result.contains("[PRIVATE_KEY]"));
    }

    #[test]
    fn test_connection_string_detection() {
        // PostgreSQL
        assert!(contains_pii(
            "postgres://user:password123@localhost:5432/mydb"
        ));
        assert!(contains_pii(
            "postgresql://admin:secret@db.example.com/prod"
        ));

        // MySQL
        assert!(contains_pii("mysql://root:pass@127.0.0.1:3306/database"));

        // MongoDB
        assert!(contains_pii("mongodb://user:pass@cluster.mongodb.net/db"));
        assert!(contains_pii(
            "mongodb+srv://admin:secret@cluster.mongodb.net"
        ));

        // Redis
        assert!(contains_pii("redis://:password@redis.example.com:6379"));
        assert!(contains_pii("rediss://:secret@secure-redis.com:6380"));

        let result = remove_pii("DATABASE_URL=postgres://user:secret@host/db");
        assert!(
            result.contains("[CONNECTION_STRING]") || result.contains("[URL_WITH_CREDENTIALS]")
        );
    }

    #[test]
    fn test_url_with_credentials() {
        assert!(contains_pii(
            "https://user:password@api.example.com/endpoint"
        ));
        assert!(contains_pii("ftp://admin:secret@ftp.server.com/files"));

        let result = remove_pii("API: https://apikey:secret@service.com/v1");
        assert!(!result.contains("secret"));
    }

    // ==================== ADDITIONAL API TOKENS ====================

    #[test]
    fn test_slack_token_detection() {
        for prefix in ["xoxb", "xoxp", "xapp"] {
            let sample = format!("{prefix}-{}-{}-{}", "1".repeat(12), "2".repeat(13), "a".repeat(24));
            assert!(contains_pii(&sample));
        }

        let sample = format!("SLACK_TOKEN=xoxb-{}", "sample".repeat(4));
        let result = remove_pii(&sample);
        assert!(result.contains("[SLACK_TOKEN]") || result.contains("[ENV_SECRET]"));
    }

    #[test]
    fn test_discord_token_detection() {
        let sample = ["A".repeat(24), "B".repeat(6), "C".repeat(27)].join(".");
        assert!(contains_pii(&sample));
    }

    #[test]
    fn test_gitlab_token_detection() {
        assert!(contains_pii("glpat-xxxxxxxxxxxxxxxxxxxx"));
        assert!(contains_pii("glcbt-xxxxxxxxxxxxxxxxxxxx"));

        let result = remove_pii("GITLAB_TOKEN=glpat-abc123def456ghi789jkl012");
        assert!(result.contains("[GITLAB_TOKEN]") || result.contains("[ENV_SECRET]"));
    }

    #[test]
    fn test_npm_pypi_tokens() {
        // NPM
        assert!(contains_pii("npm_abcdefghijklmnopqrstuvwxyz1234567890"));

        // PyPI (longer format)
        let pypi = "pypi-AgEIcHlwaS5vcmcCJGNmNjk2MTZmLWY4MjMtNGNlYy1hMTlmLWMxMWE1MGMz";
        assert!(contains_pii(pypi));
    }

    #[test]
    fn test_telegram_token_detection() {
        // Format: bot_id:secret (8-10 digit bot ID, 35 char secret)
        assert!(contains_pii(
            "123456789:ABCdefGHIjklMNOpqrsTUVwxyz123456789"
        ));
        // 35-char secret required by regex
        assert!(contains_pii(
            "9876543210:abcdefghijklmnopqrstuvwxyz123456789"
        ));
    }

    #[test]
    fn test_sendgrid_key_detection() {
        let sendgrid = "SG.abcdefghijklmnopqrstuv.wxyz1234567890abcdefghijklmnopqrstuvwxyz123";
        assert!(contains_pii(sendgrid));
    }

    #[test]
    fn test_anthropic_key_detection() {
        assert!(contains_pii("sk-ant-api03-abcdefghijklmnopqrstuvwxyz"));

        let result = remove_pii("ANTHROPIC_API_KEY=sk-ant-api03-abcdef123456");
        assert!(result.contains("[ANTHROPIC_KEY]") || result.contains("[ENV_SECRET]"));
    }

    #[test]
    fn test_aws_secret_detection() {
        let aws_secret = "aws_secret_access_key = wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
        assert!(contains_pii(aws_secret));

        let result = remove_pii(aws_secret);
        assert!(result.contains("[AWS_SECRET]"));
    }

    // ==================== FINANCIAL ====================

    #[test]
    fn test_iban_detection() {
        assert!(contains_pii("DE89370400440532013000")); // German IBAN
        assert!(contains_pii("GB82WEST12345698765432")); // UK IBAN
        assert!(contains_pii("FR7630006000011234567890189")); // French IBAN

        let result = remove_pii("Bank account: DE89370400440532013000");
        // IBAN may be detected as IBAN or another pattern that matches first
        assert!(
            result.contains("[IBAN]") || !result.contains("DE89370400440532013000"),
            "IBAN not redacted, result: {}",
            result
        );
    }

    // ==================== CRYPTO & 2FA ====================

    #[test]
    fn test_seed_phrase_detection() {
        let seed = "seed phrase: abandon ability able about above absent absorb abstract absurd abuse access accident";
        assert!(contains_pii(seed));

        let recovery = "recovery words: witch collapse practice feed shame open despair creek road again ice least";
        assert!(contains_pii(recovery));

        let result = remove_pii(seed);
        assert!(result.contains("[SEED_PHRASE]"));
    }

    #[test]
    fn test_2fa_backup_codes() {
        assert!(contains_pii("backup codes: 1234-5678 8765-4321 1111-2222"));
        assert!(contains_pii("recovery codes: ABCD1234 EFGH5678 IJKL9012"));
        assert!(contains_pii("2fa codes: 12345678 87654321 11112222"));
    }

    // ==================== PERFORMANCE WITH ALL PATTERNS ====================

    #[test]
    fn test_performance_with_all_new_patterns() {
        use std::time::Instant;

        // Text with many PII types
        let input = "Email: test@example.com, postgres://user:pass@host/db, \
                     key: sk-ant-api03-abc123, IBAN: DE89370400440532013000, \
                     -----BEGIN RSA PRIVATE KEY-----, xoxb-token-here-1234567890";

        let start = Instant::now();
        for _ in 0..1000 {
            let _ = remove_pii(input);
        }
        let duration = start.elapsed();

        // Should still be reasonably fast with all patterns
        assert!(
            duration.as_millis() < 500,
            "PII removal too slow: {:?} for 1000 iterations",
            duration
        );
    }

    #[test]
    fn test_bitwarden_password_manager_scenarios() {
        // When Bitwarden shows passwords, common UI patterns:

        // Password with copy button context
        assert!(contains_pii("password: MyS3cr3tP@ssw0rd!"));

        // Master password field
        assert!(contains_pii("Master Password: hunter2"));

        // Password dots (masked)
        assert!(contains_pii("••••••••••••"));

        // The reveal button was clicked - but no label
        // This is harder - we'd need entropy detection for unlabeled passwords
        // For now, we detect common password manager field labels
        assert!(contains_pii("encryption password MyS3cretPass123"));
    }

    // ==================== #2340: PHONE REGEX FALSE POSITIVE TESTS ====================

    #[test]
    fn test_phone_should_not_match_database_ids() {
        // The exact case from issue #2340
        assert_eq!(
            remove_pii("LinkedAccountId: 215805592"),
            "LinkedAccountId: 215805592",
            "9-digit database ID should not be redacted as PHONE"
        );
    }

    #[test]
    fn test_phone_should_not_match_numeric_identifiers() {
        // Various numeric IDs that should NOT be redacted
        let cases = vec![
            ("user_id: 3847561290", "10-digit user ID"),
            ("order #2581473960", "10-digit order number"),
            ("Account 215805592", "9-digit account number"),
            ("Transaction: 9182736450", "10-digit transaction ID"),
            ("frame_id=4829371650", "10-digit frame ID in URL param"),
            ("entity/2581473960/details", "ID in URL path"),
            ("Row 847392", "6-digit row number"),
            ("PID: 29384", "5-digit process ID"),
            ("build 20250301142530", "timestamp-style build number"),
        ];

        for (input, desc) in cases {
            assert_eq!(
                remove_pii(input),
                input,
                "{} should not be redacted: {}",
                desc,
                input
            );
        }
    }

    #[test]
    fn test_phone_should_not_match_bare_10_digit_number() {
        // A bare 10-digit number without any phone formatting
        assert_eq!(
            remove_pii("2345678901"),
            "2345678901",
            "bare 10-digit number without formatting should not match as PHONE"
        );
    }

    #[test]
    fn test_phone_should_match_formatted_numbers() {
        // Real phone numbers WITH formatting should still be detected
        let cases = vec![
            ("Call 234-567-8901", "dashed format"),
            ("Phone: (234) 567-8901", "parenthesized area code"),
            ("Cell: 234.567.8901", "dotted format"),
            ("+1-234-567-8901", "country code with dashes"),
            ("+1 234 567 8901", "country code with spaces"),
            ("Reach me at (800) 555-1234", "toll-free parenthesized"),
            ("fax: 555-123-4567", "dashed in context"),
            ("+12345678901", "country code prefix, no separators"),
        ];

        for (input, desc) in &cases {
            let result = remove_pii(input);
            assert!(
                result.contains("[PHONE]"),
                "{} should be detected as PHONE: {} -> {}",
                desc,
                input,
                result
            );
        }
    }

    #[test]
    fn test_phone_should_not_corrupt_clipboard_data() {
        // Real-world clipboard content from issue #2340
        let clipboard = "LinkedAccountId: 215805592\nSessionToken: abc123\nTimestamp: 1709312530";
        let result = remove_pii(clipboard);
        assert!(
            result.contains("215805592"),
            "database ID in clipboard should be preserved: {}",
            result
        );
    }

    #[test]
    fn test_phone_should_not_match_ids_in_urls() {
        let url = "https://app.example.com/users/3847561290/settings";
        assert_eq!(
            remove_pii(url),
            url,
            "numeric ID in URL path should not be redacted"
        );
    }

    #[test]
    fn test_phone_should_not_match_timestamp_digits() {
        // Unix timestamps, date-based IDs
        let cases = vec![
            "created_at: 1709312530",
            "modified: 1709400000",
            "id: 20250301142530",
        ];

        for input in cases {
            assert_eq!(
                remove_pii(input),
                input,
                "timestamp-like number should not be redacted: {}",
                input
            );
        }
    }

    #[test]
    fn masks_values_that_touch_japanese_text() {
        let aws_key = format!("鍵はAKIA{}です", "X".repeat(16));
        for (input, expected) in [
            ("連絡先taro@example.comまで", "連絡先[EMAIL]まで"),
            (
                "連絡先ｔａｒｏ＠ｅｘａｍｐｌｅ．ｃｏｍまで",
                "連絡先[EMAIL]まで",
            ),
            ("番号4532-1234-5678-9012です", "番号[CREDIT_CARD]です"),
            ("宛先?to=taro%40example.comを開く", "宛先?to=[EMAIL]を開く"),
            (aws_key.as_str(), "鍵は[AWS_KEY]です"),
        ] {
            assert_eq!(remove_pii(input), expected);
            assert!(contains_pii(input), "{input}");
        }
    }

    #[test]
    fn masks_japanese_phone_numbers() {
        for number in [
            "090-1234-5678",
            "09012345678",
            "03-1234-5678",
            "03(1234)5678",
            "(03)1234-5678",
            "045-123-4567",
            "0120-123-456",
            "+81 90-1234-5678",
            "+81-3-1234-5678",
            "０９０−１２３４−５６７８",
            "０３（１２３４）５６７８",
            "０９０ー１２３４ー５６７８",
        ] {
            let input = format!("電話{number}まで");
            assert_eq!(remove_pii(&input), "電話[PHONE]まで", "{number}");
            assert_eq!(get_pii_type(&input).as_deref(), Some("PHONE"), "{number}");
        }
    }

    #[test]
    fn masks_my_number_by_its_check_digit_or_label() {
        // 123456789018 carries a valid check digit; 123456789012 does not.
        for (input, expected) in [
            ("番号123456789018です", "番号[MY_NUMBER]です"),
            ("番号1234 5678 9018です", "番号[MY_NUMBER]です"),
            (
                "番号１２３４－５６７８－９０１８です",
                "番号[MY_NUMBER]です",
            ),
            ("マイナンバー：123456789012", "マイナンバー：[MY_NUMBER]"),
            ("個人番号 1234-5678-9012", "個人番号 [MY_NUMBER]"),
            // Other numbers in front of it.
            ("1 123456789018", "1 [MY_NUMBER]"),
            ("2026-12-23 123456789018", "2026-12-23 [MY_NUMBER]"),
            ("26-1234-5678-9018", "26-[MY_NUMBER]"),
        ] {
            assert_eq!(remove_pii(input), expected);
            assert_eq!(get_pii_type(input).as_deref(), Some("MY_NUMBER"), "{input}");
        }
        // Four digits in front make it look like a card number.
        assert_eq!(remove_pii("100-0001 1234 5678 9018"), "100-[CREDIT_CARD]");
    }

    #[test]
    fn keeps_other_japanese_business_numbers() {
        for input in [
            "伝票番号123456789012",  // 12 digits, invalid check digit
            "法人番号1123456789018", // 13 digits
            "法人番号1-1234-5678-9018",
            "注文 2026-12-23 09:15",
            "金額 1,234,567円",
            "郵便番号100-0001",
            "請求書No.20261223-001",
            "品番0312345",
        ] {
            assert_eq!(remove_pii(input), input);
            assert!(!contains_pii(input), "{input}");
        }
    }

    fn masked_lines(lines: &[&str]) -> String {
        remove_pii_from_lines(&lines.join("\n"))
    }

    /// The same lines as single words, the way their places are stored.
    fn masked_words(lines: &[&str]) -> Vec<String> {
        let words: Vec<HashMap<String, String>> = lines
            .iter()
            .enumerate()
            .flat_map(|(line, text)| {
                text.split(' ').map(move |word| {
                    HashMap::from([
                        ("line_num".to_string(), line.to_string()),
                        ("text".to_string(), word.to_string()),
                    ])
                })
            })
            .collect();
        let masked = remove_pii_from_text_json(&words);
        masked.iter().map(|word| word["text"].clone()).collect()
    }

    #[test]
    fn values_below_each_other_are_masked_one_by_one() {
        assert_eq!(
            masked_lines(&[
                "カード番号",
                "電話",
                "マイナンバー",
                "4111 1111 1111 1111",
                "03-1234-5678",
                "1234 5678 9018",
                "試験 太郎",
            ]),
            "カード番号 電話 マイナンバー [CREDIT_CARD] [PHONE] [MY_NUMBER] 試験 太郎"
        );
        assert_eq!(
            masked_lines(&["taro@example.com", "Phone"]),
            "[EMAIL] Phone"
        );
    }

    #[test]
    fn values_that_run_over_lines_are_masked() {
        for (lines, value) in [
            (&["4111 1111", "1111 1111", "次へ"][..], "1111"),
            (&["4111", "1111", "1111", "1111", "次へ"], "1111"),
            (&["1201", "4111", "1111", "1111", "1111", "次へ"], "1111"),
            (&["マイナンバー", "1234 5678 9012", "次へ"], "9012"),
            (&["1234", "5678", "9018", "次へ"], "9018"),
            (&["090-1234", "-5678", "次へ"], "5678"),
            (&["4111-1111-", "1111-1111", "次へ"], "1111"),
            (&["1234-5678-", "9018", "次へ"], "9018"),
            (&["03-1234-", "5678", "次へ"], "5678"),
            (&["0120-123-", "456", "次へ"], "456"),
            (&["123-45-", "6789", "次へ"], "6789"),
            (&["192.168.", "10.24", "次へ"], "10.24"),
            (&["password:", "hunter2", "次へ"], "hunter2"),
            (
                &[
                    "aws_secret_access_key:",
                    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJ0123",
                    "次へ",
                ],
                "uvwxyz",
            ),
            (
                &[
                    "seed phrase: abandon ability able about",
                    "above absent absorb abstract",
                    "absurd abuse access accident",
                    "次へ",
                ],
                "accident",
            ),
            (
                &["taro.test@example-", "company.example.com 次へ"],
                "company",
            ),
            (&["taro.test@exam", "ple.com", "次へ"], "ple"),
            (&["taro.test", "@example.com", "次へ"], "taro"),
            (
                &[
                    "sk-ant-api03-abcdefghijklmnopqrstuvwxyz",
                    "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
                    "abcdefghij-end",
                    "次へ",
                ],
                "end",
            ),
        ] {
            for masked in [masked_lines(lines), masked_words(lines).join(" ")] {
                assert!(!masked.contains(value), "{lines:?} became {masked}");
                assert!(masked.ends_with("次へ"), "{lines:?} became {masked}");
            }
        }
    }

    #[test]
    fn words_are_masked_line_by_line() {
        assert_eq!(
            masked_words(&[
                "4111 1111 1111 1111",
                "03-1234-5678",
                "1234 5678 9018",
                "太郎"
            ]),
            [
                ["[CREDIT_CARD]"; 4].as_slice(),
                &["[PHONE]"],
                &["[MY_NUMBER]"; 3],
                &["太郎"]
            ]
            .concat()
        );
        assert_eq!(
            masked_words(&["4111 1111", "1111 1111", "太郎"]),
            [["[CREDIT_CARD]"; 4].as_slice(), &["太郎"]].concat()
        );
        let list = ["2026-1201", "2026-1202", "2026-1203"];
        assert_eq!(masked_words(&list), list);
    }

    #[test]
    fn every_piece_of_a_wrapped_word_keeps_its_place() {
        // The pieces of a masked word are painted over in the picture.
        assert_eq!(
            masked_words(&["メール taro.test@example-", "company.example.com 次へ"]),
            ["メール", "[EMAIL]", "[EMAIL]", "次へ"]
        );
        assert_eq!(
            masked_words(&["4111-1111-", "1111-1111"]),
            ["[CREDIT_CARD]", "[CREDIT_CARD]"]
        );
        assert_eq!(
            masked_words(&["2026-", "1201", "次へ"]),
            ["2026-", "1201", "次へ"]
        );
    }

    #[test]
    fn a_wrapped_value_with_its_label_on_another_line_is_masked() {
        for (lines, value) in [
            (&["password:", "AB12-", "3456"][..], &["AB12", "3456"][..]),
            (&["電話", "03-1234-", "5678"], &["1234", "5678"]),
            (&["4111 1111-", "1111 1111"], &["1111"]),
            (&["1234 5678-", "9018"], &["1234", "5678", "9018"]),
            (&["4111-", "1111-", "1111 1111"], &["1111"]),
        ] {
            let text = masked_lines(lines);
            let words = masked_words(lines).join(" ");
            for part in value {
                assert!(!text.contains(part), "{lines:?}: {text}");
                assert!(!words.contains(part), "{lines:?}: {words}");
            }
        }
    }

    #[test]
    fn a_number_next_to_another_one_is_masked_whole() {
        for (text, masked) in [
            ("20261201 1234 5678 9018", "[CREDIT_CARD]"),
            ("2026-1201 4111-1111-1111-1111", "[CREDIT_CARD]"),
            ("password: 4111 1111 1111 1111", "password: [PASSWORD]"),
            (
                "backup code: 1234 5678 9018 password: hunter2",
                "[BACKUP_CODE]: [PASSWORD]",
            ),
            // Misread, but the first digits pass as a My Number.
            ("4111 1111 1111 1112", "[CREDIT_CARD]"),
        ] {
            assert_eq!(remove_pii(text), masked);
        }
        for lines in [
            &["20261201 1234 5678 9018"][..],
            &["03-1234-", "5678 4111 1111 1111 1111"],
        ] {
            let text = masked_lines(lines);
            let words = masked_words(lines).join(" ");
            for part in ["1111", "1234", "5678", "9018"] {
                assert!(!text.contains(part), "{lines:?}: {text}");
                assert!(!words.contains(part), "{lines:?}: {words}");
            }
        }
    }

    #[test]
    fn a_number_inside_a_longer_value_does_not_split_it() {
        for (text, masked) in [
            ("taro.09012345678@example.com", "[EMAIL]"),
            ("taro-1234-5678-9018@example.com", "[EMAIL]"),
            ("+81 90-1234-5678@example.com", "[PHONE]"),
        ] {
            assert_eq!(remove_pii(text), masked);
            assert_eq!(masked_lines(&["連絡先", text]), format!("連絡先 {masked}"));
            let words = masked_words(&["連絡先", text]).join(" ");
            assert!(!words.contains("example"), "{words}");
        }
    }

    #[test]
    fn a_whole_number_is_not_taken_for_a_continued_one() {
        let lines = ["1-", "1234-5678-9018"];
        assert_eq!(masked_lines(&lines), "1- [MY_NUMBER]");
        assert_eq!(masked_words(&lines), ["1-", "[MY_NUMBER]"]);
    }

    #[test]
    fn numbers_of_a_list_are_kept() {
        for lines in [
            &["2026-1201", "2026-1202", "2026-1203", "2026-1204"][..],
            &["20261201", "20261202", "20261203", "20261204"],
            &["12001", "12002", "12003", "12004"],
            &["500", "300", "1200", "128,400", "56,320"],
            &["1200", "-5678", "-300"],
            &["10.0.0", "1", "2"],
            &["会計入力", "取引先：山田商店", "請求番号：2026-1201"],
        ] {
            assert_eq!(masked_lines(lines), lines.join(" "));
        }
    }
}
