use std::fs::File;
use std::io::{self, BufReader, BufWriter, Read, Seek, SeekFrom, Write};
use std::path::Path;

#[derive(Debug, Clone, Copy)]
#[allow(dead_code)]
pub struct WavInfo {
    pub channels: u16,
    pub sample_rate: u32,
    pub bits_per_sample: u16,
    pub data_offset: u64,
    pub data_bytes: u64,
}

#[allow(dead_code)]
impl WavInfo {
    pub fn total_samples(&self) -> u64 {
        let bytes_per_sample = (self.bits_per_sample as u64 / 8).max(1) * (self.channels as u64).max(1);
        self.data_bytes / bytes_per_sample
    }

    pub fn duration_seconds(&self) -> f64 {
        if self.sample_rate == 0 {
            0.0
        } else {
            self.total_samples() as f64 / self.sample_rate as f64
        }
    }
}

pub fn open_wav<P: AsRef<Path>>(path: P) -> io::Result<(BufReader<File>, WavInfo)> {
    let file = File::open(path)?;
    let file_len = file.metadata()?.len();
    let mut reader = BufReader::with_capacity(256 * 1024, file);

    let mut head = [0u8; 12];
    reader.read_exact(&mut head)?;
    if &head[0..4] != b"RIFF" || &head[8..12] != b"WAVE" {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "Not a RIFF/WAVE file"));
    }

    let mut channels = 0u16;
    let mut sample_rate = 0u32;
    let mut bits_per_sample = 0u16;
    let mut audio_format = 0u16;
    let mut data_offset = None;
    let mut data_bytes = 0u64;

    loop {
        let mut chunk = [0u8; 8];
        if let Err(e) = reader.read_exact(&mut chunk) {
            if e.kind() == io::ErrorKind::UnexpectedEof {
                break;
            }
            return Err(e);
        }
        let id = &chunk[0..4];
        let size = u32::from_le_bytes([chunk[4], chunk[5], chunk[6], chunk[7]]) as u64;
        if id == b"fmt " {
            let mut fmt_buf = vec![0u8; size.min(64) as usize];
            reader.read_exact(&mut fmt_buf)?;
            if fmt_buf.len() < 16 {
                return Err(io::Error::new(io::ErrorKind::InvalidData, "Truncated fmt chunk"));
            }
            audio_format = u16::from_le_bytes([fmt_buf[0], fmt_buf[1]]);
            channels = u16::from_le_bytes([fmt_buf[2], fmt_buf[3]]);
            sample_rate = u32::from_le_bytes([fmt_buf[4], fmt_buf[5], fmt_buf[6], fmt_buf[7]]);
            bits_per_sample = u16::from_le_bytes([fmt_buf[14], fmt_buf[15]]);
            let rem = size.saturating_sub(fmt_buf.len() as u64);
            let pad = size & 1;
            if rem + pad > 0 {
                reader.seek(SeekFrom::Current((rem + pad) as i64))?;
            }
        } else if id == b"data" {
            let offset = reader.stream_position()?;
            // Handle FFmpeg streaming WAVs where size may be 0xFFFFFFFF or larger than remaining bytes
            let remaining = file_len.saturating_sub(offset);
            let actual = if size == 0xFFFF_FFFF || size > remaining {
                remaining
            } else {
                size
            };
            data_offset = Some(offset);
            data_bytes = actual;
            break;
        } else {
            let skip = size + (size & 1);
            reader.seek(SeekFrom::Current(skip as i64))?;
        }
    }

    if audio_format != 1 || channels == 0 || sample_rate == 0 || bits_per_sample != 16 {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            format!(
                "Expected PCM16 WAV (got format={}, ch={}, rate={}, bits={})",
                audio_format, channels, sample_rate, bits_per_sample
            ),
        ));
    }

    let offset = data_offset.ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "WAV missing data chunk"))?;
    Ok((
        reader,
        WavInfo {
            channels,
            sample_rate,
            bits_per_sample,
            data_offset: offset,
            data_bytes,
        },
    ))
}

pub fn read_wav_i16_mono<P: AsRef<Path>>(path: P, expected_rate: u32) -> io::Result<Vec<i16>> {
    let (mut reader, info) = open_wav(path)?;
    if info.channels != 1 || info.sample_rate != expected_rate {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            format!(
                "Expected {} Hz mono WAV, got {} Hz {} ch",
                expected_rate, info.sample_rate, info.channels
            ),
        ));
    }
    let sample_count = (info.data_bytes / 2) as usize;
    let mut raw = vec![0u8; sample_count * 2];
    reader.read_exact(&mut raw)?;
    let mut samples = Vec::with_capacity(sample_count);
    for chunk in raw.chunks_exact(2) {
        samples.push(i16::from_le_bytes([chunk[0], chunk[1]]));
    }
    Ok(samples)
}

pub fn write_wav_i16_mono<P: AsRef<Path>>(path: P, sample_rate: u32, samples: &[i16]) -> io::Result<()> {
    let file = File::create(path)?;
    let mut w = BufWriter::with_capacity(256 * 1024, file);
    let data_bytes = (samples.len() as u64).saturating_mul(2);
    let riff_size = (36 + data_bytes).min(u32::MAX as u64) as u32;
    w.write_all(b"RIFF")?;
    w.write_all(&riff_size.to_le_bytes())?;
    w.write_all(b"WAVE")?;
    w.write_all(b"fmt ")?;
    w.write_all(&16u32.to_le_bytes())?;
    w.write_all(&1u16.to_le_bytes())?; // PCM
    w.write_all(&1u16.to_le_bytes())?; // mono
    w.write_all(&sample_rate.to_le_bytes())?;
    w.write_all(&(sample_rate * 2).to_le_bytes())?;
    w.write_all(&2u16.to_le_bytes())?;
    w.write_all(&16u16.to_le_bytes())?;
    w.write_all(b"data")?;
    w.write_all(&(data_bytes.min(u32::MAX as u64) as u32).to_le_bytes())?;

    let mut buf = [0u8; 8192];
    for chunk in samples.chunks(4096) {
        for (i, &s) in chunk.iter().enumerate() {
            let b = s.to_le_bytes();
            buf[i * 2] = b[0];
            buf[i * 2 + 1] = b[1];
        }
        w.write_all(&buf[..chunk.len() * 2])?;
    }
    w.flush()
}
