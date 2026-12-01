#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Season {
    Normal,
    Winter,
    Halloween,
    Easter,
    Birthday,
    Valentine,
}

impl Season {
    pub fn from_date(month: u32, day: u32) -> Self {
        match (month, day) {
            (12, _) => Self::Winter,
            (10, _) => Self::Halloween,
            (4, _) => Self::Easter,
            (6, 28) => Self::Birthday,
            (2, 14) => Self::Valentine,
            _ => Self::Normal,
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Normal => "normal",
            Self::Winter => "winter",
            Self::Halloween => "halloween",
            Self::Easter => "easter",
            Self::Birthday => "birthday",
            Self::Valentine => "valentine",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recurring_calendar_includes_entire_months_and_exact_days() {
        for day in 1..=31 {
            assert_eq!(Season::from_date(12, day), Season::Winter);
            assert_eq!(Season::from_date(10, day), Season::Halloween);
            if day <= 30 {
                assert_eq!(Season::from_date(4, day), Season::Easter);
                assert_eq!(
                    Season::from_date(6, day),
                    if day == 28 {
                        Season::Birthday
                    } else {
                        Season::Normal
                    }
                );
            }
            if day <= 29 {
                assert_eq!(
                    Season::from_date(2, day),
                    if day == 14 {
                        Season::Valentine
                    } else {
                        Season::Normal
                    }
                );
            }
        }
        for month in [1, 3, 5, 7, 8, 9, 11] {
            assert_eq!(Season::from_date(month, 14), Season::Normal);
            assert_eq!(Season::from_date(month, 28), Season::Normal);
        }
    }
}
